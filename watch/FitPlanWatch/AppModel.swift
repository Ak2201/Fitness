import FitPlanCore
import Foundation
import SwiftUI
import WatchKit

/// The watch app's state: pairing, the start screen, the live workout (logged here first, sent by the outbox) and the summary.
@MainActor
final class AppModel: ObservableObject {
    enum Screen: Equatable {
        case launching, pairing, home, workout, summary(Summary)
    }

    @Published var screen: Screen = .launching
    @Published var home: Home?
    @Published var logger: LoggerState?
    @Published var rest = RestTimer()
    @Published var restLabel: String?
    /// Where to jump after rest (or straight away mid-superset).
    @Published var focus: SetRef?
    @Published var message: String?
    @Published var busy = false
    @Published private(set) var pendingSets = 0

    let health = WorkoutSessionManager()
    private let api: APIClient
    private var outbox: Outbox
    private let outboxFile = OutboxFile.standard()
    private var restTask: Task<Void, Never>?
    private var flushTask: Task<Void, Never>?

    init() {
        api = APIClient(baseURL: AppConfig.baseURL, store: KeychainTokenStore())
        outbox = outboxFile.load()
        pendingSets = outbox.items.count
    }

#if DEBUG
    /// UI tests in the simulator skip the Health permission sheet.
    static let skipHealth = ProcessInfo.processInfo.environment["FITPLAN_SKIP_HEALTH"] == "1"
#else
    static let skipHealth = false
#endif

    // MARK: Start-up and pairing

    func launch() async {
        guard screen == .launching else { return }
        if await api.isPaired { await loadHome() } else { screen = .pairing }
    }

    func pair(code: String) async {
        busy = true
        defer { busy = false }
        message = nil
        do {
            try await api.pair(code: code, deviceName: WKInterfaceDevice.current().name)
            await loadHome()
        } catch {
            message = text(for: error, fallback: "Couldn't pair. Check the code and try again.")
        }
    }

    func loadHome() async {
        do {
            let h = try await api.home()
            home = h
            if screen != .workout { screen = .home }
            message = nil
            flushSoon()
        } catch {
            handle(error, fallback: "Couldn't load your routines.")
            if screen == .launching { screen = .home }
        }
    }

    // MARK: Workout

    func start(_ request: StartRequest) async {
        busy = true
        defer { busy = false }
        do {
            let started = try await api.start(request)
            await open(workoutId: started.id)
        } catch {
            handle(error, fallback: "Couldn't start the workout.")
        }
    }

    func open(workoutId: String) async {
        do {
            let w = try await api.workout(id: workoutId)
            guard !w.finished else { return await loadHome() }
            var state = LoggerState(workout: w)
            // Sets logged here but not sent yet still show as logged.
            for case let .save(id, body) in outbox.items where id == w.id {
                if let i = state.exercises.firstIndex(where: { $0.slug == body.exerciseSlug }) {
                    if !state.exercises[i].sets.contains(where: { $0.setNumber == body.setNumber }) { state.addSet(exercise: i) }
                    _ = state.log(SetRef(exercise: i, setNumber: body.setNumber),
                                  values: SetValues(weightKg: body.weightKg, reps: body.reps, durationSeconds: body.durationSeconds, distanceM: body.distanceM))
                }
            }
            logger = state
            focus = state.nextPending()
            screen = .workout
            if !Self.skipHealth { await health.start(at: w.startDate ?? Date()) }
        } catch {
            handle(error, fallback: "Couldn't open the workout.")
        }
    }

    /// Logs a set: shown at once, sent by the outbox, then rest (or the next superset exercise).
    func log(_ ref: SetRef, values: SetValues) {
        guard var state = logger, let body = state.log(ref, values: values) else {
            message = "Fill in every value first."
            return
        }
        logger = state
        enqueue(.save(workoutId: state.workout.id, body: body))
        WKInterfaceDevice.current().play(.success)
        let plan = state.afterLogging(ref)
        focus = plan.next
        if let seconds = plan.seconds, seconds > 0 {
            startRest(seconds: seconds, label: plan.label)
        } else {
            restLabel = nil
        }
    }

    func unlog(_ ref: SetRef) {
        guard var state = logger, state.unlog(ref) else { return }
        logger = state
        let slug = state.exercises[ref.exercise].slug
        enqueue(.delete(workoutId: state.workout.id, exerciseSlug: slug, setNumber: ref.setNumber))
    }

    func addSet(exercise: Int) -> SetRef? {
        guard var state = logger else { return nil }
        let ref = state.addSet(exercise: exercise)
        logger = state
        return ref
    }

    func setType(_ ref: SetRef, _ type: SetType) {
        guard var state = logger else { return }
        state.setType(ref, type)
        logger = state
    }

    func finish() async {
        guard let state = logger else { return }
        busy = true
        defer { busy = false }
        await flush()
        guard outbox.pending(for: state.workout.id) == 0 else {
            message = "Some sets haven't reached FitPlan yet. Check the connection and try again. They're safe on the watch."
            return
        }
        do {
            let summary = try await api.finish(workoutId: state.workout.id)
            await health.finish(workoutId: state.workout.id)
            stopRest()
            logger = nil
            screen = .summary(summary)
        } catch {
            handle(error, fallback: "Couldn't finish the workout.")
        }
    }

    func discard() async {
        guard let state = logger else { return }
        busy = true
        defer { busy = false }
        do {
            try await api.discard(workoutId: state.workout.id)
            outbox.drop(workoutId: state.workout.id)
            saveOutbox()
            health.discard()
            stopRest()
            logger = nil
            await loadHome()
        } catch {
            handle(error, fallback: "Couldn't discard the workout.")
        }
    }

    func closeSummary() async {
        screen = .home
        await loadHome()
    }

    // MARK: Rest timer

    func startRest(seconds: Int, label: String?) {
        rest.start(seconds: seconds)
        restLabel = label
        scheduleRestEnd()
    }

    func adjustRest(by seconds: Int) {
        rest.adjust(by: seconds)
        scheduleRestEnd()
    }

    func stopRest() {
        rest.stop()
        restLabel = nil
        restTask?.cancel()
    }

    private func scheduleRestEnd() {
        restTask?.cancel()
        let left = rest.remaining()
        restTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(left))
            guard !Task.isCancelled, let self else { return }
            WKInterfaceDevice.current().play(.stop)
            self.rest.stop()
        }
    }

    // MARK: Outbox

    private func enqueue(_ op: OutboxOp) {
        outbox.enqueue(op)
        saveOutbox()
        flushSoon()
    }

    private func saveOutbox() {
        outboxFile.save(outbox)
        pendingSets = outbox.items.count
    }

    /// Sends queued sets now, and keeps retrying every 20 s while any are left.
    private func flushSoon() {
        guard flushTask == nil else { return }
        flushTask = Task { [weak self] in
            while let self, !Task.isCancelled {
                await self.flush()
                if self.outbox.isEmpty { break }
                try? await Task.sleep(for: .seconds(20))
            }
            self?.flushTask = nil
        }
    }

    private var flushing = false
    private var resync: String?

    /// Sends queued changes one by one, removing each only after the server has it. Sets logged meanwhile stay queued.
    private func flush() async {
        guard !flushing else { return }
        flushing = true
        defer { flushing = false }
        while let op = outbox.items.first {
            switch await api.send(op) {
            case .sent:
                outbox.remove(op)
            case .rejected:
                outbox.remove(op)
                message = "A set couldn't be saved, so it was taken off. Check its values and log it again."
                // Show what the server really has, so a refused set never looks logged.
                if let id = logger?.workout.id, id == op.workoutId { resync = id }
            case .retryLater:
                saveOutbox()
                if !(await api.isPaired) { handle(APIError.signedOut, fallback: "") }
                return
            }
            saveOutbox()
        }
        if let id = resync {
            resync = nil
            await open(workoutId: id)
        }
    }

    // MARK: Errors

    private func handle(_ error: Error, fallback: String) {
        if (error as? APIError) == .signedOut {
            logger = nil
            screen = .pairing
            message = "This watch was signed out. Get a new code under More → Apple Watch."
            return
        }
        message = text(for: error, fallback: fallback)
    }

    private func text(for error: Error, fallback: String) -> String {
        switch error as? APIError {
        case .offline: return "No connection. Try again when the watch is online."
        case let .rejected(m), let .server(m): return m
        default: return fallback
        }
    }
}

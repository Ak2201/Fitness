import Foundation
import HealthKit

/**
 Runs the gym session as an Apple Watch workout (strength training): the app keeps running between sets, heart
 rate and active calories show live, and the finished workout is saved to Apple Health. Nothing here is sent to
 the FitPlan server; Health data stays on the watch and in Apple Health.
 */
@MainActor
final class WorkoutSessionManager: NSObject, ObservableObject {
    @Published private(set) var heartRate: Int?
    @Published private(set) var activeKcal: Int = 0
    @Published private(set) var running = false

    private let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?

    var available: Bool { HKHealthStore.isHealthDataAvailable() }

    func requestAuthorization() async -> Bool {
        guard available else { return false }
        let share: Set<HKSampleType> = [HKObjectType.workoutType()]
        let read: Set<HKObjectType> = [HKQuantityType(.heartRate), HKQuantityType(.activeEnergyBurned), HKObjectType.workoutType()]
        do {
            try await store.requestAuthorization(toShare: share, read: read)
            return true
        } catch {
            return false
        }
    }

    /// Starts (or keeps) the workout session; `startDate` is when the FitPlan workout began.
    func start(at startDate: Date) async {
        guard available, session == nil else { return }
        guard await requestAuthorization() else { return }
        let config = HKWorkoutConfiguration()
        config.activityType = .traditionalStrengthTraining
        config.locationType = .indoor
        do {
            let session = try HKWorkoutSession(healthStore: store, configuration: config)
            let builder = session.associatedWorkoutBuilder()
            builder.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: config)
            session.delegate = self
            builder.delegate = self
            self.session = session
            self.builder = builder
            let start = min(startDate, Date())
            session.startActivity(with: start)
            try await builder.beginCollection(at: start)
            running = true
        } catch {
            session = nil
            builder = nil
            running = false
        }
    }

    /// Ends the session and saves it to Apple Health, tagged with the FitPlan workout id.
    func finish(workoutId: String) async {
        guard let session, let builder else { return }
        session.end()
        do {
            try await builder.endCollection(at: Date())
            try await builder.addMetadata([HKMetadataKeyExternalUUID: workoutId])
            _ = try await builder.finishWorkout()
        } catch {}
        reset()
    }

    /// Ends the session without saving anything (workout discarded).
    func discard() {
        session?.end()
        builder?.discardWorkout()
        reset()
    }

    private func reset() {
        session = nil
        builder = nil
        running = false
        heartRate = nil
        activeKcal = 0
    }
}

extension WorkoutSessionManager: HKWorkoutSessionDelegate {
    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState, from fromState: HKWorkoutSessionState, date: Date) {}
    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {}
}

extension WorkoutSessionManager: HKLiveWorkoutBuilderDelegate {
    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    nonisolated func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        let hr = workoutBuilder.statistics(for: HKQuantityType(.heartRate))?.mostRecentQuantity()?.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
        let kcal = workoutBuilder.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity()?.doubleValue(for: .kilocalorie())
        Task { @MainActor in
            if let hr { self.heartRate = Int(hr.rounded()) }
            if let kcal { self.activeKcal = Int(kcal.rounded()) }
        }
    }
}

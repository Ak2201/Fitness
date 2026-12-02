import Foundation

/// What the watch sends to save one set (PUT /api/watch/workouts/:id/sets). kg and metres.
public struct SaveSetBody: Codable, Equatable, Hashable, Sendable {
    public var exerciseSlug: String
    public var position: Int
    public var setNumber: Int
    public var weightKg: Double?
    public var reps: Int?
    public var durationSeconds: Int?
    public var distanceM: Double?
    public var rpe: Double?
    public var setType: SetType

    enum CodingKeys: String, CodingKey { case exerciseSlug, position, setNumber, weightKg, reps, durationSeconds, distanceM, rpe, setType }

    /// Empty values are sent as null (the default encoder would leave them out).
    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(exerciseSlug, forKey: .exerciseSlug)
        try c.encode(position, forKey: .position)
        try c.encode(setNumber, forKey: .setNumber)
        try c.encode(weightKg, forKey: .weightKg)
        try c.encode(reps, forKey: .reps)
        try c.encode(durationSeconds, forKey: .durationSeconds)
        try c.encode(distanceM, forKey: .distanceM)
        try c.encode(rpe, forKey: .rpe)
        try c.encode(setType, forKey: .setType)
    }
}

/// After logging a set: rest (or go straight to the next superset exercise) and what's next.
public struct RestPlan: Equatable, Sendable {
    /// nil = no rest (mid-superset: go straight to `next`).
    public var seconds: Int?
    public var label: String?
    public var next: SetRef?
}

public struct SetRef: Equatable, Hashable, Sendable, Identifiable {
    public var exercise: Int
    public var setNumber: Int
    public var id: String { "\(exercise)-\(setNumber)" }
    public init(exercise: Int, setNumber: Int) {
        self.exercise = exercise
        self.setNumber = setNumber
    }
}

/**
 The live workout on the watch: the server's exercises and sets plus what's been logged here. Logging updates
 the state at once (the outbox sends it); targets are never changed on the watch.
 */
public struct LoggerState: Equatable, Sendable {
    public var workout: WatchWorkout
    public var units: Units { workout.units }
    public var exercises: [WatchExercise] { workout.exercises }

    public init(workout: WatchWorkout) {
        var w = workout
        w.exercises.sort { $0.position < $1.position }
        self.workout = w
    }

    func set(_ ref: SetRef) -> WatchSet? {
        guard exercises.indices.contains(ref.exercise) else { return nil }
        return exercises[ref.exercise].sets.first { $0.setNumber == ref.setNumber }
    }

    /// Values to start editing from: what's logged, else the target, else last time, else the set before.
    public func prefill(_ ref: SetRef) -> SetValues {
        guard let s = set(ref) else { return SetValues() }
        let type = exercises[ref.exercise].trackingType
        if let saved = s.saved { return type.keep(saved) }
        if let t = s.target { return type.keep(t) }
        if s.setType != .warmup, let p = s.previous { return type.keep(p) }
        let before = exercises[ref.exercise].sets.filter { $0.setNumber < ref.setNumber }.reversed()
        if let last = before.first(where: { $0.saved != nil })?.saved ?? before.first(where: { $0.target != nil })?.target { return type.keep(last) }
        return type.keep(SetValues())
    }

    /// Marks a set logged and returns what to send. Nil when the values don't fit the exercise.
    public mutating func log(_ ref: SetRef, values: SetValues) -> SaveSetBody? {
        guard let s = set(ref), let i = exercises[ref.exercise].sets.firstIndex(where: { $0.setNumber == ref.setNumber }) else { return nil }
        let ex = exercises[ref.exercise]
        let v = ex.trackingType.keep(values)
        guard ex.trackingType.isComplete(v) else { return nil }
        workout.exercises[ref.exercise].sets[i].saved = v
        return SaveSetBody(exerciseSlug: ex.slug, position: ex.position, setNumber: s.setNumber, weightKg: v.weightKg, reps: v.reps,
                           durationSeconds: v.durationSeconds, distanceM: v.distanceM, rpe: nil, setType: s.setType)
    }

    /// Un-ticks a logged set (the server row is deleted).
    public mutating func unlog(_ ref: SetRef) -> Bool {
        guard exercises.indices.contains(ref.exercise), let i = exercises[ref.exercise].sets.firstIndex(where: { $0.setNumber == ref.setNumber }),
              exercises[ref.exercise].sets[i].saved != nil else { return false }
        workout.exercises[ref.exercise].sets[i].saved = nil
        return true
    }

    /// Adds a set after the last one (max 20, like the server).
    @discardableResult
    public mutating func addSet(exercise: Int) -> SetRef? {
        guard exercises.indices.contains(exercise) else { return nil }
        let n = (exercises[exercise].sets.map(\.setNumber).max() ?? 0) + 1
        guard n <= 20 else { return nil }
        workout.exercises[exercise].sets.append(WatchSet(setNumber: n))
        return SetRef(exercise: exercise, setNumber: n)
    }

    /// Changes the type of a set that isn't logged yet (a logged one keeps the type it was saved with).
    public mutating func setType(_ ref: SetRef, _ type: SetType) {
        guard exercises.indices.contains(ref.exercise), let i = exercises[ref.exercise].sets.firstIndex(where: { $0.setNumber == ref.setNumber }),
              exercises[ref.exercise].sets[i].saved == nil else { return }
        workout.exercises[ref.exercise].sets[i].setType = type
    }

    /// Indices of the exercises in the same superset as `exercise` (in order), or just that exercise.
    public func group(of exercise: Int) -> [Int] {
        guard let g = exercises[exercise].supersetGroup else { return [exercise] }
        return exercises.indices.filter { exercises[$0].supersetGroup == g }
    }

    func firstPending(_ exercise: Int) -> SetRef? {
        exercises[exercise].sets.first { $0.saved == nil }.map { SetRef(exercise: exercise, setNumber: $0.setNumber) }
    }

    /// The next set to do in this exercise after `setNumber` (then any earlier one that was skipped).
    func pending(_ exercise: Int, after setNumber: Int) -> SetRef? {
        let open = exercises[exercise].sets.filter { $0.saved == nil }
        let pick = open.first { $0.setNumber > setNumber } ?? open.first
        return pick.map { SetRef(exercise: exercise, setNumber: $0.setNumber) }
    }

    /// The first set not yet logged, in order (where to open the workout).
    public func nextPending() -> SetRef? {
        for i in exercises.indices { if let r = firstPending(i) { return r } }
        return nil
    }

    /// The row label: "W" for a warm-up, else the working-set number ("1", "2", …; drop/failure add "D"/"F").
    public func label(_ ref: SetRef) -> String {
        guard let s = set(ref) else { return "" }
        if s.setType == .warmup { return "W" }
        let n = exercises[ref.exercise].sets.filter { $0.setType != .warmup && $0.setNumber <= ref.setNumber }.count
        return "\(n)\(s.setType.short)"
    }

    func describeNext(_ ref: SetRef) -> String {
        let ex = exercises[ref.exercise]
        let values = prefill(ref)
        let detail = ex.trackingType.isComplete(values) ? " · \(units.describe(values, type: ex.trackingType))" : ""
        let l = label(ref)
        return (l == "W" ? "warm-up" : "set \(l)") + detail
    }

    /**
     What happens after logging `ref` (same rules as the web app's rest timer): in a superset, go straight to the
     next exercise of the round; after the round (or a single exercise) rest for the exercise's rest time, then
     the next set of the same exercise (or the group's first exercise with sets left), else the next exercise.
     */
    public func afterLogging(_ ref: SetRef) -> RestPlan {
        let exercise = ref.exercise
        let g = group(of: exercise)
        if g.count > 1, let at = g.firstIndex(of: exercise) {
            for i in g[(at + 1)...] { if let r = firstPending(i) { return RestPlan(seconds: nil, label: nil, next: r) } }
        }
        let rest = exercises[exercise].restSeconds
        let inGroup = g.count > 1 ? g.lazy.compactMap { self.firstPending($0) }.first : pending(exercise, after: ref.setNumber)
        if let r = inGroup {
            let name = g.count > 1 || r.exercise != exercise ? "\(exercises[r.exercise].name) " : ""
            return RestPlan(seconds: rest, label: "Next: \(name)\(describeNext(r))", next: r)
        }
        let after = (g.last ?? exercise) + 1
        for i in exercises.indices where i >= after {
            if let r = firstPending(i) { return RestPlan(seconds: rest, label: "Next: \(exercises[i].name) · \(describeNext(r))", next: r) }
        }
        return RestPlan(seconds: rest, label: "Last set done. Finish when you're ready.", next: nil)
    }

    /// Working sets logged and their volume (warm-ups don't count).
    public var stats: (sets: Int, volumeKg: Double) {
        var sets = 0
        var volume = 0.0
        for ex in exercises {
            for s in ex.sets where s.setType != .warmup {
                guard let v = s.saved else { continue }
                sets += 1
                if ex.trackingType.countsVolume { volume += (v.weightKg ?? 0) * Double(v.reps ?? 0) }
            }
        }
        return (sets, volume)
    }
}

import Foundation

/// How an exercise is tracked; decides which values a set has (same rules as src/lib/workouts/tracking.ts).
public enum TrackingType: String, Codable, CaseIterable, Sendable {
    case weightReps = "weight_reps"
    case bodyweightReps = "bodyweight_reps"
    case weightedBodyweight = "weighted_bodyweight"
    case assistedBodyweight = "assisted_bodyweight"
    case duration
    case distanceDuration = "distance_duration"
    case weightDistance = "weight_distance"

    /// Unknown types from a newer server fall back to weight × reps, like the web app.
    public init(from decoder: Decoder) throws {
        let raw = try decoder.singleValueContainer().decode(String.self)
        self = TrackingType(rawValue: raw) ?? .weightReps
    }

    public enum WeightKind: Sendable { case load, added, assist }

    public var weight: WeightKind? {
        switch self {
        case .weightReps, .weightDistance: return .load
        case .weightedBodyweight: return .added
        case .assistedBodyweight: return .assist
        default: return nil
        }
    }
    public var hasReps: Bool { [.weightReps, .bodyweightReps, .weightedBodyweight, .assistedBodyweight].contains(self) }
    public var hasDuration: Bool { self == .duration || self == .distanceDuration }
    public var distanceScale: DistanceScale? {
        switch self {
        case .distanceDuration: return .long
        case .weightDistance: return .short
        default: return nil
        }
    }
    /// Volume (weight × reps) counts for plain lifts and added weight.
    public var countsVolume: Bool { self == .weightReps || self == .weightedBodyweight }

    /// The fields a set of this type has, in the order the watch shows them.
    public var fields: [SetField] {
        var f: [SetField] = []
        if weight != nil { f.append(.weight) }
        if hasReps { f.append(.reps) }
        if distanceScale != nil { f.append(.distance) }
        if hasDuration { f.append(.duration) }
        return f
    }

    /// Keeps only the values this type uses; an empty added/assisting weight counts as 0 (plain bodyweight).
    public func keep(_ v: SetValues) -> SetValues {
        SetValues(
            weightKg: weight == nil ? nil : (v.weightKg ?? (weight == .load ? nil : 0)),
            reps: hasReps ? v.reps : nil,
            durationSeconds: hasDuration ? v.durationSeconds : nil,
            distanceM: distanceScale == nil ? nil : v.distanceM
        )
    }

    /// Whether a set has what it needs to be logged (mirrors checkSetValues on the server).
    public func isComplete(_ v: SetValues) -> Bool {
        let k = keep(v)
        if weight == .load && k.weightKg == nil { return false }
        if hasReps && k.reps == nil { return false }
        // Like the server, 0 counts as missing for time and distance.
        let time = (k.durationSeconds ?? 0) > 0, distance = (k.distanceM ?? 0) > 0
        if self == .duration && !time { return false }
        if self == .distanceDuration && !time && !distance { return false }
        if self == .weightDistance && !distance { return false }
        return true
    }
}

public enum SetField: String, CaseIterable, Sendable { case weight, reps, distance, duration }

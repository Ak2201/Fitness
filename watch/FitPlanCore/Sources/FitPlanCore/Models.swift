import Foundation

// Mirrors the JSON of /api/watch/* (see src/lib/watch/view.ts and the route handlers).
// Weights are always kg and distances metres; convert only for display with `Units`.

public enum WeightUnit: String, Codable, Sendable { case kg, lb }
public enum DistanceUnit: String, Codable, Sendable { case km, mi }

public struct Units: Codable, Equatable, Sendable {
    public var weight: WeightUnit
    public var distance: DistanceUnit
    public init(weight: WeightUnit = .kg, distance: DistanceUnit = .km) {
        self.weight = weight
        self.distance = distance
    }
}

public struct SetValues: Codable, Equatable, Hashable, Sendable {
    public var weightKg: Double?
    public var reps: Int?
    public var durationSeconds: Int?
    public var distanceM: Double?
    public init(weightKg: Double? = nil, reps: Int? = nil, durationSeconds: Int? = nil, distanceM: Double? = nil) {
        self.weightKg = weightKg
        self.reps = reps
        self.durationSeconds = durationSeconds
        self.distanceM = distanceM
    }
}

public enum SetType: String, Codable, CaseIterable, Sendable {
    case warmup, normal, drop, failure

    public var short: String {
        switch self {
        case .warmup: return "W"
        case .normal: return ""
        case .drop: return "D"
        case .failure: return "F"
        }
    }
    public var label: String {
        switch self {
        case .warmup: return "Warm-up"
        case .normal: return "Normal"
        case .drop: return "Drop set"
        case .failure: return "To failure"
        }
    }
}

public struct WatchSet: Codable, Equatable, Sendable {
    public var setNumber: Int
    public var setType: SetType
    public var target: SetValues?
    public var previous: SetValues?
    public var saved: SetValues?
    public init(setNumber: Int, setType: SetType = .normal, target: SetValues? = nil, previous: SetValues? = nil, saved: SetValues? = nil) {
        self.setNumber = setNumber
        self.setType = setType
        self.target = target
        self.previous = previous
        self.saved = saved
    }
}

public struct WatchExercise: Codable, Equatable, Sendable, Identifiable {
    public var slug: String
    public var name: String
    public var trackingType: TrackingType
    public var position: Int
    public var restSeconds: Int
    public var supersetGroup: Int?
    public var repMin: Int?
    public var repMax: Int?
    public var note: String?
    public var sets: [WatchSet]
    public var id: String { slug }
    public init(slug: String, name: String, trackingType: TrackingType = .weightReps, position: Int, restSeconds: Int = 90, supersetGroup: Int? = nil,
                repMin: Int? = nil, repMax: Int? = nil, note: String? = nil, sets: [WatchSet]) {
        self.slug = slug
        self.name = name
        self.trackingType = trackingType
        self.position = position
        self.restSeconds = restSeconds
        self.supersetGroup = supersetGroup
        self.repMin = repMin
        self.repMax = repMax
        self.note = note
        self.sets = sets
    }
}

public struct WatchWorkout: Codable, Equatable, Sendable {
    public var id: String
    public var name: String
    public var startedAt: String
    public var finished: Bool
    public var isDeload: Bool
    public var units: Units
    public var exercises: [WatchExercise]

    public var startDate: Date? { ISO8601.parse(startedAt) }
}

public struct OpenWorkout: Codable, Equatable, Sendable {
    public var id: String
    public var name: String
    public var startedAt: String
}

public struct UpNext: Codable, Equatable, Sendable {
    public var sessionId: String
    public var name: String
    public var exercises: Int
    public var isToday: Bool
    public var date: String
}

public struct RoutineItem: Codable, Equatable, Sendable, Identifiable {
    public var id: String
    public var name: String
    public var folder: String?
    public var exercises: Int
}

public struct Home: Codable, Equatable, Sendable {
    public var units: Units
    public var open: OpenWorkout?
    public var upNext: UpNext?
    public var routines: [RoutineItem]
}

public struct StartResponse: Codable, Equatable, Sendable {
    public var id: String
    public var resumed: Bool
}

public struct Summary: Codable, Equatable, Sendable {
    public struct Record: Codable, Equatable, Sendable, Hashable {
        public var exercise: String
        public var label: String
    }
    public var name: String
    public var durationSeconds: Int?
    public var sets: Int
    public var volumeKg: Double
    public var records: [Record]
}

public struct TokenPair: Codable, Equatable, Sendable {
    public var accessToken: String
    public var refreshToken: String
    public var expiresAt: Int?
    public init(accessToken: String, refreshToken: String, expiresAt: Int?) {
        self.accessToken = accessToken
        self.refreshToken = refreshToken
        self.expiresAt = expiresAt
    }
}

public enum StartRequest: Equatable, Sendable {
    case session(String), routine(String), empty
}

enum ISO8601 {
    static func parse(_ s: String) -> Date? {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: s) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: s)
    }
}

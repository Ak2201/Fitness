import Foundation

/// The rest timer keeps only its end time, so it stays right if the app sleeps or the screen dims.
public struct RestTimer: Equatable, Sendable {
    public private(set) var endsAt: Date?
    public private(set) var total: Int = 0
    public init() {}

    public mutating func start(seconds: Int, now: Date = Date()) {
        total = max(0, seconds)
        endsAt = total > 0 ? now.addingTimeInterval(TimeInterval(total)) : nil
    }
    /// ±15 s from the buttons; never below zero.
    public mutating func adjust(by seconds: Int, now: Date = Date()) {
        guard let end = endsAt else { return }
        let left = max(0, end.timeIntervalSince(now) + Double(seconds))
        endsAt = now.addingTimeInterval(left)
        total = max(total + seconds, Int(left.rounded()))
    }
    public mutating func stop() {
        endsAt = nil
        total = 0
    }
    public func remaining(now: Date = Date()) -> Int {
        guard let end = endsAt else { return 0 }
        return max(0, Int(end.timeIntervalSince(now).rounded(.up)))
    }
    public func isRunning(now: Date = Date()) -> Bool { remaining(now: now) > 0 }
    public func progress(now: Date = Date()) -> Double {
        guard total > 0 else { return 0 }
        return min(1, max(0, 1 - Double(remaining(now: now)) / Double(total)))
    }
}

import Foundation

/// A change waiting to reach the server. Saves and deletes are idempotent there, so retrying is safe.
public enum OutboxOp: Codable, Equatable, Sendable {
    case save(workoutId: String, body: SaveSetBody)
    case delete(workoutId: String, exerciseSlug: String, setNumber: Int)

    var key: String {
        switch self {
        case let .save(w, b): return "\(w)|\(b.exerciseSlug)|\(b.setNumber)"
        case let .delete(w, slug, n): return "\(w)|\(slug)|\(n)"
        }
    }
    public var workoutId: String {
        switch self {
        case let .save(w, _), let .delete(w, _, _): return w
        }
    }
}

public enum SendOutcome: Sendable {
    /// Saved: remove it.
    case sent
    /// The server refused it for good (e.g. a value out of range): remove it and count it.
    case rejected
    /// No connection or signed out: keep it and stop for now.
    case retryLater
}

/// Sets logged on the watch, in order, until the server has them. Newer changes to the same set replace older ones.
public struct Outbox: Codable, Equatable, Sendable {
    public private(set) var items: [OutboxOp] = []
    public private(set) var rejected = 0
    public init() {}

    public mutating func enqueue(_ op: OutboxOp) {
        items.removeAll { $0.key == op.key }
        items.append(op)
    }
    public var isEmpty: Bool { items.isEmpty }
    public func pending(for workoutId: String) -> Int { items.filter { $0.workoutId == workoutId }.count }

    /// Sends in order; stops at the first `retryLater`. Returns true when everything was sent.
    @discardableResult
    public mutating func flush(_ send: (OutboxOp) async -> SendOutcome) async -> Bool {
        while let op = items.first {
            switch await send(op) {
            case .sent:
                items.removeFirst()
            case .rejected:
                items.removeFirst()
                rejected += 1
            case .retryLater:
                return false
            }
        }
        return true
    }

    /// Removes exactly this change once it was sent. A newer change to the same set (queued meanwhile) stays.
    public mutating func remove(_ op: OutboxOp) {
        if let i = items.firstIndex(of: op) { items.remove(at: i) }
    }

    public mutating func drop(workoutId: String) { items.removeAll { $0.workoutId == workoutId } }
    public mutating func clearRejected() { rejected = 0 }
}

/// Keeps the outbox in a file (Application Support), so sets survive the app being closed.
public struct OutboxFile: Sendable {
    public let url: URL
    public init(url: URL) { self.url = url }

    public static func standard() -> OutboxFile {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return OutboxFile(url: dir.appendingPathComponent("outbox.json"))
    }
    public func load() -> Outbox {
        guard let data = try? Data(contentsOf: url), let box = try? JSONDecoder().decode(Outbox.self, from: data) else { return Outbox() }
        return box
    }
    public func save(_ box: Outbox) {
        guard let data = try? JSONEncoder().encode(box) else { return }
        #if os(watchOS) || os(iOS)
        try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        #else
        try? data.write(to: url, options: [.atomic])
        #endif
    }
}

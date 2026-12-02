import Foundation

public enum APIError: Error, Equatable, Sendable {
    /// The watch was signed out (or never paired): ask for a new code.
    case signedOut
    /// No connection (or the server couldn't be reached).
    case offline
    /// The server refused the request; the message can be shown as is.
    case rejected(String)
    /// Something went wrong on the server; try again later.
    case server(String)
    case badResponse
}

/// Where the watch keeps its session (Keychain in the app, memory in tests).
public protocol TokenStore: Sendable {
    func load() -> TokenPair?
    func save(_ tokens: TokenPair?)
}

public final class MemoryTokenStore: TokenStore, @unchecked Sendable {
    private let lock = NSLock()
    private var tokens: TokenPair?
    public init(_ tokens: TokenPair? = nil) { self.tokens = tokens }
    public func load() -> TokenPair? { lock.withLock { tokens } }
    public func save(_ tokens: TokenPair?) { lock.withLock { self.tokens = tokens } }
}

/**
 Talks to the /api/watch routes. Sends the session's access token, refreshes it when it's about to expire or the server
 says it expired (once per request), and clears the session when the server says the watch was signed out.
 */
public actor APIClient {
    private let baseURL: URL
    private let store: TokenStore
    private let session: URLSession
    private let now: @Sendable () -> Date
    private let timeZone: @Sendable () -> String
    private var refreshing: Task<TokenPair, Error>?

    public init(baseURL: URL, store: TokenStore, session: URLSession = .shared,
                now: @escaping @Sendable () -> Date = { Date() },
                timeZone: @escaping @Sendable () -> String = { TimeZone.current.identifier }) {
        self.baseURL = baseURL
        self.store = store
        self.session = session
        self.now = now
        self.timeZone = timeZone
    }

    public var isPaired: Bool { store.load() != nil }

    // MARK: Endpoints

    public func pair(code: String, deviceName: String?) async throws {
        struct Body: Encodable { let code: String; let deviceName: String? }
        let tokens: TokenPair = try await send("POST", "api/watch/pair", body: Body(code: code, deviceName: deviceName), auth: false)
        store.save(tokens)
    }

    public func home() async throws -> Home { try await send("GET", "api/watch/home") }

    public func start(_ request: StartRequest) async throws -> StartResponse {
        struct Body: Encodable { let kind: String; let id: String? }
        let body: Body
        switch request {
        case let .session(id): body = Body(kind: "session", id: id)
        case let .routine(id): body = Body(kind: "routine", id: id)
        case .empty: body = Body(kind: "empty", id: nil)
        }
        return try await send("POST", "api/watch/workouts", body: body)
    }

    public func workout(id: String) async throws -> WatchWorkout { try await send("GET", "api/watch/workouts/\(id)") }

    public func saveSet(workoutId: String, body: SaveSetBody) async throws {
        let _: Ignored = try await send("PUT", "api/watch/workouts/\(workoutId)/sets", body: body)
    }

    public func deleteSet(workoutId: String, exerciseSlug: String, setNumber: Int) async throws {
        struct Body: Encodable { let exerciseSlug: String; let setNumber: Int }
        let _: Ignored = try await send("DELETE", "api/watch/workouts/\(workoutId)/sets", body: Body(exerciseSlug: exerciseSlug, setNumber: setNumber))
    }

    public func finish(workoutId: String) async throws -> Summary {
        struct Response: Decodable { let summary: Summary? }
        let r: Response = try await send("POST", "api/watch/workouts/\(workoutId)/finish", body: [String: String]())
        guard let s = r.summary else { throw APIError.badResponse }
        return s
    }

    public func discard(workoutId: String) async throws {
        let _: Ignored = try await send("DELETE", "api/watch/workouts/\(workoutId)")
    }

    /// Sends one queued change; how it went decides whether the outbox keeps it.
    public func send(_ op: OutboxOp) async -> SendOutcome {
        do {
            switch op {
            case let .save(w, body): try await saveSet(workoutId: w, body: body)
            case let .delete(w, slug, n): try await deleteSet(workoutId: w, exerciseSlug: slug, setNumber: n)
            }
            return .sent
        } catch APIError.rejected {
            return .rejected
        } catch {
            return .retryLater
        }
    }

    public func signOutLocally() { store.save(nil) }

    // MARK: Plumbing

    private struct Ignored: Decodable {}
    private struct ErrorBody: Decodable { let error: String?; let signedOut: Bool?; let expired: Bool? }

    private func send<T: Decodable>(_ method: String, _ path: String, auth: Bool = true) async throws -> T {
        try await send(method, path, body: Optional<[String: String]>.none, auth: auth)
    }

    private func send<T: Decodable, B: Encodable>(_ method: String, _ path: String, body: B?, auth: Bool = true) async throws -> T {
        var retried = false
        while true {
            var req = URLRequest(url: baseURL.appendingPathComponent(path))
            req.httpMethod = method
            req.timeoutInterval = 20
            req.setValue("application/json", forHTTPHeaderField: "Accept")
            req.setValue(timeZone(), forHTTPHeaderField: "X-Time-Zone")
            if let body {
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                req.httpBody = try JSONEncoder().encode(body)
            }
            if auth {
                req.setValue("Bearer \(try await accessToken())", forHTTPHeaderField: "Authorization")
            }
            let data: Data
            let response: URLResponse
            do {
                (data, response) = try await session.data(for: req)
            } catch {
                throw APIError.offline
            }
            guard let http = response as? HTTPURLResponse else { throw APIError.badResponse }
            if (200..<300).contains(http.statusCode) {
                if T.self == Ignored.self { return Ignored() as! T }
                do { return try JSONDecoder().decode(T.self, from: data) } catch { throw APIError.badResponse }
            }
            let err = try? JSONDecoder().decode(ErrorBody.self, from: data)
            let message = err?.error ?? "Something went wrong."
            if http.statusCode == 401 {
                if auth, err?.expired == true, !retried {
                    retried = true
                    _ = try await refresh(force: true)
                    continue
                }
                if auth || err?.signedOut == true { store.save(nil) }
                throw auth ? APIError.signedOut : APIError.rejected(message)
            }
            if (400..<500).contains(http.statusCode) { throw APIError.rejected(message) }
            throw APIError.server(message)
        }
    }

    /// A valid access token, refreshed first if it expires within a minute.
    private func accessToken() async throws -> String {
        guard let tokens = store.load() else { throw APIError.signedOut }
        if let exp = tokens.expiresAt, Double(exp) - now().timeIntervalSince1970 < 60 {
            return try await refresh(force: false).accessToken
        }
        return tokens.accessToken
    }

    /// One refresh at a time; concurrent requests wait for the same one.
    private func refresh(force: Bool) async throws -> TokenPair {
        if let running = refreshing { return try await running.value }
        guard let tokens = store.load() else { throw APIError.signedOut }
        let task = Task { () throws -> TokenPair in
            struct Body: Encodable { let refreshToken: String }
            var req = URLRequest(url: baseURL.appendingPathComponent("api/watch/session"))
            req.httpMethod = "POST"
            req.timeoutInterval = 20
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONEncoder().encode(Body(refreshToken: tokens.refreshToken))
            let data: Data
            let response: URLResponse
            do { (data, response) = try await session.data(for: req) } catch { throw APIError.offline }
            guard let http = response as? HTTPURLResponse else { throw APIError.badResponse }
            if http.statusCode == 401 { throw APIError.signedOut }
            guard (200..<300).contains(http.statusCode), let fresh = try? JSONDecoder().decode(TokenPair.self, from: data) else { throw APIError.server("Couldn't refresh the session.") }
            return fresh
        }
        refreshing = task
        defer { refreshing = nil }
        do {
            let fresh = try await task.value
            store.save(fresh)
            return fresh
        } catch APIError.signedOut {
            store.save(nil)
            throw APIError.signedOut
        }
    }
}

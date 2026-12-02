import XCTest
@testable import FitPlanCore

/// A fake server: each request is answered by `handler`, and every request is recorded.
final class StubProtocol: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) static var handler: ((URLRequest) -> (Int, String))?
    nonisolated(unsafe) static var requests: [URLRequest] = []
    nonisolated(unsafe) static var offline = false

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        var req = request
        if req.httpBody == nil, let stream = req.httpBodyStream {
            stream.open()
            var data = Data()
            let buf = UnsafeMutablePointer<UInt8>.allocate(capacity: 4096)
            while stream.hasBytesAvailable { let n = stream.read(buf, maxLength: 4096); if n <= 0 { break }; data.append(buf, count: n) }
            buf.deallocate()
            stream.close()
            req.httpBody = data
        }
        Self.requests.append(req)
        if Self.offline {
            client?.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet))
            return
        }
        let (status, body) = Self.handler?(req) ?? (500, "{}")
        client?.urlProtocol(self, didReceive: HTTPURLResponse(url: req.url!, statusCode: status, httpVersion: nil, headerFields: nil)!, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Data(body.utf8))
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}

final class APIClientTests: XCTestCase {
    var store: MemoryTokenStore!
    var client: APIClient!
    let now = Date(timeIntervalSince1970: 1_800_000_000)

    override func setUp() {
        StubProtocol.requests = []
        StubProtocol.offline = false
        StubProtocol.handler = nil
        let config = URLSessionConfiguration.ephemeral
        config.protocolClasses = [StubProtocol.self]
        store = MemoryTokenStore(TokenPair(accessToken: "access-1", refreshToken: "refresh-1", expiresAt: 1_800_003_600))
        let t = now
        client = APIClient(baseURL: URL(string: "https://fitplan.example")!, store: store, session: URLSession(configuration: config), now: { t }, timeZone: { "Asia/Kolkata" })
    }

    func path(_ r: URLRequest) -> String { r.url!.path }

    func testSendsTheTokenAndTimeZone() async throws {
        StubProtocol.handler = { _ in (200, #"{"units":{"weight":"kg","distance":"km"},"open":null,"upNext":null,"routines":[]}"#) }
        let home = try await client.home()
        XCTAssertEqual(home.routines, [])
        let r = StubProtocol.requests[0]
        XCTAssertEqual(r.value(forHTTPHeaderField: "Authorization"), "Bearer access-1")
        XCTAssertEqual(r.value(forHTTPHeaderField: "X-Time-Zone"), "Asia/Kolkata")
        XCTAssertEqual(path(r), "/api/watch/home")
    }

    func testRefreshesOnceWhenTheServerSaysExpiredThenRetries() async throws {
        StubProtocol.handler = { r in
            if r.url!.path == "/api/watch/session" { return (200, #"{"accessToken":"access-2","refreshToken":"refresh-2","expiresAt":1800007200}"#) }
            if r.value(forHTTPHeaderField: "Authorization") == "Bearer access-1" { return (401, #"{"error":"Session expired.","expired":true}"#) }
            return (200, #"{"id":"w1","resumed":false}"#)
        }
        let started = try await client.start(.empty)
        XCTAssertEqual(started, StartResponse(id: "w1", resumed: false))
        XCTAssertEqual(StubProtocol.requests.map(path), ["/api/watch/workouts", "/api/watch/session", "/api/watch/workouts"])
        XCTAssertEqual(store.load()?.refreshToken, "refresh-2")
        let refreshBody = String(data: StubProtocol.requests[1].httpBody!, encoding: .utf8)!
        XCTAssertTrue(refreshBody.contains("refresh-1"))
    }

    func testRefreshesFirstWhenAboutToExpire() async throws {
        store.save(TokenPair(accessToken: "access-1", refreshToken: "refresh-1", expiresAt: Int(now.timeIntervalSince1970) + 30))
        StubProtocol.handler = { r in
            r.url!.path == "/api/watch/session" ? (200, #"{"accessToken":"access-2","refreshToken":"refresh-2","expiresAt":1800007200}"#) : (200, #"{"id":"w1","resumed":true}"#)
        }
        _ = try await client.start(.routine("r1"))
        XCTAssertEqual(StubProtocol.requests.map(path), ["/api/watch/session", "/api/watch/workouts"])
        XCTAssertEqual(StubProtocol.requests[1].value(forHTTPHeaderField: "Authorization"), "Bearer access-2")
        let body = String(data: StubProtocol.requests[1].httpBody!, encoding: .utf8)!
        XCTAssertTrue(body.contains(#""kind":"routine""#) && body.contains(#""id":"r1""#))
    }

    func testSignedOutClearsTheSession() async {
        StubProtocol.handler = { _ in (401, #"{"error":"This watch was signed out.","signedOut":true}"#) }
        do {
            _ = try await client.home()
            XCTFail("expected signedOut")
        } catch {
            XCTAssertEqual(error as? APIError, .signedOut)
        }
        XCTAssertNil(store.load())
        let paired = await client.isPaired
        XCTAssertFalse(paired)
    }

    func testOfflineAndRefusedRequestsMapToOutboxOutcomes() async {
        let op = OutboxOp.save(workoutId: "w1", body: SaveSetBody(exerciseSlug: "bench", position: 1, setNumber: 1, weightKg: 60, reps: 8, durationSeconds: nil, distanceM: nil, rpe: nil, setType: .normal))
        StubProtocol.offline = true
        var outcome = await client.send(op)
        XCTAssertEqual("\(outcome)", "retryLater")
        StubProtocol.offline = false
        StubProtocol.handler = { _ in (400, #"{"error":"Enter reps"}"#) }
        outcome = await client.send(op)
        XCTAssertEqual("\(outcome)", "rejected")
        StubProtocol.handler = { _ in (200, #"{"id":"s1"}"#) }
        outcome = await client.send(op)
        XCTAssertEqual("\(outcome)", "sent")
        XCTAssertEqual(StubProtocol.requests.last?.httpMethod, "PUT")
        XCTAssertEqual(path(StubProtocol.requests.last!), "/api/watch/workouts/w1/sets")
    }

    func testPairingStoresTheSessionWithoutSendingAToken() async throws {
        store.save(nil)
        StubProtocol.handler = { _ in (200, #"{"accessToken":"a","refreshToken":"r","expiresAt":1800003600,"deviceId":"d1"}"#) }
        try await client.pair(code: "K7P2-9QXM", deviceName: "Apple Watch")
        XCTAssertNil(StubProtocol.requests[0].value(forHTTPHeaderField: "Authorization"))
        XCTAssertEqual(store.load()?.refreshToken, "r")
        StubProtocol.handler = { _ in (400, #"{"error":"That code didn't work."}"#) }
        do {
            try await client.pair(code: "WRONG-ONE", deviceName: nil)
            XCTFail("expected rejected")
        } catch {
            XCTAssertEqual(error as? APIError, .rejected("That code didn't work."))
        }
    }

    func testFinishReturnsTheSummary() async throws {
        StubProtocol.handler = { _ in (200, #"{"summary":{"name":"Push","durationSeconds":3600,"sets":12,"volumeKg":5400,"records":[{"exercise":"Bench Press","label":"Heaviest weight"}]}}"#) }
        let s = try await client.finish(workoutId: "w1")
        XCTAssertEqual(s.sets, 12)
        XCTAssertEqual(s.records.first?.label, "Heaviest weight")
    }
}

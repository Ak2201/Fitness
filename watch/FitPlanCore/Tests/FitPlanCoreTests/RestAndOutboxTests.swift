import XCTest
@testable import FitPlanCore

final class RestTimerTests: XCTestCase {
    func testCountsDownFromItsEndTimeAndAdjusts() {
        let t0 = Date(timeIntervalSince1970: 1_000)
        var r = RestTimer()
        r.start(seconds: 90, now: t0)
        XCTAssertEqual(r.remaining(now: t0), 90)
        XCTAssertEqual(r.remaining(now: t0.addingTimeInterval(30.2)), 60)
        r.adjust(by: 15, now: t0.addingTimeInterval(30))
        XCTAssertEqual(r.remaining(now: t0.addingTimeInterval(30)), 75)
        r.adjust(by: -200, now: t0.addingTimeInterval(30))
        XCTAssertFalse(r.isRunning(now: t0.addingTimeInterval(30)))
        r.start(seconds: 0, now: t0)
        XCTAssertNil(r.endsAt)
    }
}

final class OutboxTests: XCTestCase {
    func body(_ n: Int, reps: Int = 8) -> SaveSetBody {
        SaveSetBody(exerciseSlug: "bench", position: 1, setNumber: n, weightKg: 60, reps: reps, durationSeconds: nil, distanceM: nil, rpe: nil, setType: .normal)
    }

    func testNewerChangesToTheSameSetReplaceOlderOnes() {
        var box = Outbox()
        box.enqueue(.save(workoutId: "w", body: body(1)))
        box.enqueue(.save(workoutId: "w", body: body(2)))
        box.enqueue(.save(workoutId: "w", body: body(1, reps: 9)))
        box.enqueue(.delete(workoutId: "w", exerciseSlug: "bench", setNumber: 2))
        XCTAssertEqual(box.items, [.save(workoutId: "w", body: body(1, reps: 9)), .delete(workoutId: "w", exerciseSlug: "bench", setNumber: 2)])
    }

    func testFlushSendsInOrderStopsWhenOfflineAndDropsRejected() async {
        var box = Outbox()
        for n in 1...3 { box.enqueue(.save(workoutId: "w", body: body(n))) }
        var sent: [Int] = []
        let done = await box.flush { op in
            guard case let .save(_, b) = op else { return .sent }
            if b.setNumber == 3 { return .retryLater }
            sent.append(b.setNumber)
            return b.setNumber == 2 ? .rejected : .sent
        }
        XCTAssertFalse(done)
        XCTAssertEqual(sent, [1, 2])
        XCTAssertEqual(box.items.count, 1)
        XCTAssertEqual(box.rejected, 1)
        let all = await box.flush { _ in .sent }
        XCTAssertTrue(all)
        XCTAssertTrue(box.isEmpty)
    }

    func testRemovingASentChangeKeepsANewerOneForTheSameSet() {
        var box = Outbox()
        let old = OutboxOp.save(workoutId: "w", body: body(1))
        box.enqueue(old)
        box.enqueue(.save(workoutId: "w", body: body(1, reps: 10))) // edited while the old one was being sent
        box.remove(old)
        XCTAssertEqual(box.items, [.save(workoutId: "w", body: body(1, reps: 10))])
    }

    func testSurvivesBeingSavedAndLoaded() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("outbox-\(UUID()).json")
        defer { try? FileManager.default.removeItem(at: url) }
        var box = Outbox()
        box.enqueue(.save(workoutId: "w", body: body(1)))
        OutboxFile(url: url).save(box)
        XCTAssertEqual(OutboxFile(url: url).load(), box)
        XCTAssertEqual(OutboxFile(url: url.appendingPathExtension("missing")).load(), Outbox())
    }
}

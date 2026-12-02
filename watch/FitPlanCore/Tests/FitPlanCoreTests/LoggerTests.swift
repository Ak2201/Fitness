import XCTest
@testable import FitPlanCore

final class LoggerTests: XCTestCase {
    func ex(_ slug: String, _ pos: Int, sets: Int = 2, group: Int? = nil, rest: Int = 90, type: TrackingType = .weightReps) -> WatchExercise {
        WatchExercise(slug: slug, name: slug.capitalized, trackingType: type, position: pos, restSeconds: rest, supersetGroup: group,
                      sets: (1...sets).map { WatchSet(setNumber: $0, target: SetValues(weightKg: 60, reps: 8), previous: SetValues(weightKg: 57.5, reps: 8)) })
    }
    func state(_ exercises: [WatchExercise]) -> LoggerState {
        LoggerState(workout: WatchWorkout(id: "w1", name: "Push", startedAt: "2026-12-02T17:00:00Z", finished: false, isDeload: false, units: Units(), exercises: exercises))
    }

    func testPrefillUsesSavedThenTargetThenPrevious() {
        var s = state([ex("bench", 1)])
        XCTAssertEqual(s.prefill(SetRef(exercise: 0, setNumber: 1)), SetValues(weightKg: 60, reps: 8))
        _ = s.log(SetRef(exercise: 0, setNumber: 1), values: SetValues(weightKg: 62.5, reps: 7))
        XCTAssertEqual(s.prefill(SetRef(exercise: 0, setNumber: 1)), SetValues(weightKg: 62.5, reps: 7))
        let added = s.addSet(exercise: 0)!
        XCTAssertEqual(added.setNumber, 3)
        XCTAssertEqual(s.prefill(added), SetValues(weightKg: 62.5, reps: 7), "a new set starts from the last logged one")
    }

    func testLogBuildsTheServerPayloadAndRefusesIncompleteSets() {
        var s = state([ex("bench", 1)])
        XCTAssertNil(s.log(SetRef(exercise: 0, setNumber: 1), values: SetValues(reps: 8)))
        let body = s.log(SetRef(exercise: 0, setNumber: 2), values: SetValues(weightKg: 60, reps: 8, durationSeconds: 30))
        XCTAssertEqual(body, SaveSetBody(exerciseSlug: "bench", position: 1, setNumber: 2, weightKg: 60, reps: 8, durationSeconds: nil, distanceM: nil, rpe: nil, setType: .normal))
        XCTAssertEqual(s.stats.sets, 1)
        XCTAssertEqual(s.stats.volumeKg, 480)
        XCTAssertTrue(s.unlog(SetRef(exercise: 0, setNumber: 2)))
        XCTAssertFalse(s.unlog(SetRef(exercise: 0, setNumber: 2)))
        XCTAssertEqual(s.stats.sets, 0)
    }

    func testTheSetBodySendsEmptyValuesAsNull() throws {
        let body = SaveSetBody(exerciseSlug: "bench", position: 1, setNumber: 1, weightKg: 60, reps: 8, durationSeconds: nil, distanceM: nil, rpe: nil, setType: .normal)
        let json = try JSONSerialization.jsonObject(with: JSONEncoder().encode(body)) as! [String: Any]
        XCTAssertTrue(json["rpe"] is NSNull)
        XCTAssertTrue(json["durationSeconds"] is NSNull)
        XCTAssertEqual(json["reps"] as? Int, 8)
        XCTAssertEqual(json["setType"] as? String, "normal")
        XCTAssertEqual(try JSONDecoder().decode(SaveSetBody.self, from: JSONEncoder().encode(body)), body)
    }

    func testWarmupsDontCountAndTypesLockOnceLogged() {
        var s = state([ex("bench", 1)])
        s.setType(SetRef(exercise: 0, setNumber: 1), .warmup)
        _ = s.log(SetRef(exercise: 0, setNumber: 1), values: SetValues(weightKg: 40, reps: 10))
        s.setType(SetRef(exercise: 0, setNumber: 1), .normal)
        XCTAssertEqual(s.exercises[0].sets[0].setType, .warmup)
        XCTAssertEqual(s.stats.sets, 0)
    }

    func testRestAfterASingleExercise() {
        var s = state([ex("bench", 1, rest: 120), ex("fly", 2)])
        _ = s.log(SetRef(exercise: 0, setNumber: 1), values: SetValues(weightKg: 60, reps: 8))
        XCTAssertEqual(s.afterLogging(SetRef(exercise: 0, setNumber: 1)), RestPlan(seconds: 120, label: "Next: set 2 · 60 kg × 8", next: SetRef(exercise: 0, setNumber: 2)))
        _ = s.log(SetRef(exercise: 0, setNumber: 2), values: SetValues(weightKg: 60, reps: 8))
        XCTAssertEqual(s.afterLogging(SetRef(exercise: 0, setNumber: 2)), RestPlan(seconds: 120, label: "Next: Fly · set 1 · 60 kg × 8", next: SetRef(exercise: 1, setNumber: 1)))
    }

    func testSupersetsGoStraightToTheNextExerciseThenRest() {
        var s = state([ex("bench", 1, group: 1, rest: 60), ex("row", 2, group: 1, rest: 90), ex("curl", 3)])
        _ = s.log(SetRef(exercise: 0, setNumber: 1), values: SetValues(weightKg: 60, reps: 8))
        XCTAssertEqual(s.afterLogging(SetRef(exercise: 0, setNumber: 1)), RestPlan(seconds: nil, label: nil, next: SetRef(exercise: 1, setNumber: 1)))
        _ = s.log(SetRef(exercise: 1, setNumber: 1), values: SetValues(weightKg: 50, reps: 10))
        XCTAssertEqual(s.afterLogging(SetRef(exercise: 1, setNumber: 1)), RestPlan(seconds: 90, label: "Next: Bench set 2 · 60 kg × 8", next: SetRef(exercise: 0, setNumber: 2)))
    }

    func testAfterASkippedWarmUpTheNextWorkingSetComesNextAndLabelsMatchTheRows() {
        var s = state([ex("bench", 1, sets: 3)])
        s.setType(SetRef(exercise: 0, setNumber: 1), .warmup)
        XCTAssertEqual([1, 2, 3].map { s.label(SetRef(exercise: 0, setNumber: $0)) }, ["W", "1", "2"])
        _ = s.log(SetRef(exercise: 0, setNumber: 2), values: SetValues(weightKg: 60, reps: 8))
        XCTAssertEqual(s.afterLogging(SetRef(exercise: 0, setNumber: 2)), RestPlan(seconds: 90, label: "Next: set 2 · 60 kg × 8", next: SetRef(exercise: 0, setNumber: 3)))
        _ = s.log(SetRef(exercise: 0, setNumber: 3), values: SetValues(weightKg: 60, reps: 8))
        XCTAssertEqual(s.afterLogging(SetRef(exercise: 0, setNumber: 3)).label, "Next: warm-up · 60 kg × 8", "then the skipped warm-up")
    }

    func testLastSet() {
        var s = state([ex("bench", 1, sets: 1)])
        _ = s.log(SetRef(exercise: 0, setNumber: 1), values: SetValues(weightKg: 60, reps: 8))
        XCTAssertNil(s.afterLogging(SetRef(exercise: 0, setNumber: 1)).next)
        XCTAssertNil(s.nextPending())
    }
}

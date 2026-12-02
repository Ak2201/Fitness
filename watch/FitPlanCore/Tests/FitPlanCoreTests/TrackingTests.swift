import XCTest
@testable import FitPlanCore

final class TrackingTests: XCTestCase {
    func testFieldsPerType() {
        XCTAssertEqual(TrackingType.weightReps.fields, [.weight, .reps])
        XCTAssertEqual(TrackingType.bodyweightReps.fields, [.reps])
        XCTAssertEqual(TrackingType.distanceDuration.fields, [.distance, .duration])
        XCTAssertEqual(TrackingType.weightDistance.fields, [.weight, .distance])
    }

    func testCompletenessMatchesTheServer() {
        XCTAssertFalse(TrackingType.weightReps.isComplete(SetValues(reps: 8)))
        XCTAssertTrue(TrackingType.weightReps.isComplete(SetValues(weightKg: 0, reps: 8)))
        XCTAssertTrue(TrackingType.weightedBodyweight.isComplete(SetValues(reps: 8)), "empty added weight = bodyweight")
        XCTAssertFalse(TrackingType.duration.isComplete(SetValues(durationSeconds: 0)))
        XCTAssertTrue(TrackingType.distanceDuration.isComplete(SetValues(durationSeconds: 600)))
        XCTAssertFalse(TrackingType.distanceDuration.isComplete(SetValues(durationSeconds: 0, distanceM: 0)))
        XCTAssertFalse(TrackingType.weightDistance.isComplete(SetValues(weightKg: 40)))
    }

    func testUnknownTypesFallBackToWeightReps() throws {
        let t = try JSONDecoder().decode([TrackingType].self, from: Data(#"["duration","hover_board"]"#.utf8))
        XCTAssertEqual(t, [.duration, .weightReps])
    }

    func testDecodesTheServersWorkout() throws {
        let json = #"""
        {"id":"w1","name":"Push","startedAt":"2026-12-02T17:00:00.123Z","finished":false,"isDeload":false,"units":{"weight":"lb","distance":"km"},
         "exercises":[{"slug":"barbell-bench-press","name":"Bench Press","trackingType":"weight_reps","position":1,"restSeconds":120,"supersetGroup":null,
         "repMin":6,"repMax":10,"note":"Hit 8 on every set last time","sets":[{"setNumber":1,"setType":"warmup","target":{"weightKg":40,"reps":10,"durationSeconds":null,"distanceM":null},"previous":null,"saved":null}]}]}
        """#
        let w = try JSONDecoder().decode(WatchWorkout.self, from: Data(json.utf8))
        XCTAssertEqual(w.units.weight, .lb)
        XCTAssertEqual(w.exercises[0].sets[0].setType, .warmup)
        XCTAssertEqual(w.exercises[0].sets[0].target, SetValues(weightKg: 40, reps: 10))
        XCTAssertNotNil(w.startDate)
    }
}

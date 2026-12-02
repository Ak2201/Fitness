import XCTest
@testable import FitPlanCore

/// Same numbers as the web app: tests/fixtures/units-parity.json is checked by src/lib/units/parity.test.ts too.
final class UnitsTests: XCTestCase {
    struct Fixture: Decodable {
        struct DW: Decodable { let kg: Double; let unit: WeightUnit; let value: Double }
        struct WI: Decodable { let value: Double; let unit: WeightUnit; let kg: Double }
        struct DD: Decodable { let m: Double; let unit: DistanceUnit; let scale: String; let value: Double }
        struct DI: Decodable { let value: Double; let unit: DistanceUnit; let scale: String; let m: Double }
        struct FD: Decodable { let seconds: Int; let text: String }
        let displayWeight: [DW]
        let weightInputToKg: [WI]
        let displayDistance: [DD]
        let distanceInputToM: [DI]
        let formatDuration: [FD]
    }

    func fixture() throws -> Fixture {
        // watch/FitPlanCore/Tests/FitPlanCoreTests/UnitsTests.swift → repo root
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().deletingLastPathComponent()
        let data = try Data(contentsOf: root.appendingPathComponent("tests/fixtures/units-parity.json"))
        return try JSONDecoder().decode(Fixture.self, from: data)
    }

    func testMatchesTheWebApp() throws {
        let fx = try fixture()
        XCTAssertGreaterThan(fx.displayWeight.count, 10)
        for c in fx.displayWeight { XCTAssertEqual(UnitMath.displayWeight(c.kg, c.unit), c.value, "\(c)") }
        for c in fx.weightInputToKg { XCTAssertEqual(UnitMath.weightInputToKg(c.value, c.unit), c.kg, "\(c)") }
        for c in fx.displayDistance { XCTAssertEqual(UnitMath.displayDistance(c.m, c.unit, DistanceScale(rawValue: c.scale)!), c.value, "\(c)") }
        for c in fx.distanceInputToM { XCTAssertEqual(UnitMath.distanceInputToM(c.value, c.unit, DistanceScale(rawValue: c.scale)!), c.m, "\(c)") }
        for c in fx.formatDuration { XCTAssertEqual(UnitMath.formatDuration(c.seconds), c.text) }
    }

    func testFormatting() {
        XCTAssertEqual(UnitMath.formatNumber(62.5), "62.5")
        XCTAssertEqual(UnitMath.formatNumber(135), "135")
        XCTAssertEqual(UnitMath.formatNumber(1.25), "1.25")
        XCTAssertEqual(UnitMath.formatVolume(5443.1, .kg), "5,443 kg")
        let kg = Units(weight: .kg, distance: .km), lb = Units(weight: .lb, distance: .mi)
        XCTAssertEqual(kg.describe(SetValues(weightKg: 60, reps: 8), type: .weightReps), "60 kg × 8")
        XCTAssertEqual(lb.describe(SetValues(weightKg: 61.23, reps: 5), type: .weightReps), "135 lb × 5")
        XCTAssertEqual(kg.describe(SetValues(reps: 12), type: .bodyweightReps), "12 reps")
        XCTAssertEqual(kg.describe(SetValues(weightKg: 20, reps: 6), type: .assistedBodyweight), "−20 kg × 6")
        XCTAssertEqual(kg.describe(SetValues(weightKg: 0, reps: 6), type: .weightedBodyweight), "6 reps")
        XCTAssertEqual(kg.describe(SetValues(durationSeconds: 90, distanceM: 5000), type: .distanceDuration), "5 km · 1:30")
        XCTAssertEqual(kg.describe(SetValues(weightKg: 40, distanceM: 20), type: .weightDistance), "40 kg · 20 m")
        XCTAssertEqual(kg.describe(SetValues(), type: .duration), "–")
    }
}

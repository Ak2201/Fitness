import XCTest

/**
 Walkthrough against a running FitPlan server (local by default): pair with a code from More → Apple Watch,
 start a routine, log a set, rest, finish. Screenshots of each screen are kept in the test result.
 Run: TEST_RUNNER_FITPLAN_PAIR_CODE=XXXX-XXXX xcodebuild test … (skips when no code is given).
 */
final class WalkthroughUITests: XCTestCase {
    func testPairStartRoutineLogSetRestAndFinish() throws {
        let code = ProcessInfo.processInfo.environment["FITPLAN_PAIR_CODE"] ?? ""
        try XCTSkipIf(code.isEmpty, "Set TEST_RUNNER_FITPLAN_PAIR_CODE to a fresh pairing code")
        let routine = ProcessInfo.processInfo.environment["FITPLAN_ROUTINE"] ?? "Push day"

        let app = XCUIApplication()
        app.launchEnvironment["FITPLAN_PAIR_CODE"] = code
        app.launchEnvironment["FITPLAN_SKIP_HEALTH"] = "1"
        app.launch()

        XCTAssertTrue(app.buttons["Pair"].waitForExistence(timeout: 10))
        shot(app, "1-pair")
        app.buttons["Pair"].tap()

        let routineButton = app.buttons.containing(NSPredicate(format: "label CONTAINS %@", routine)).firstMatch
        XCTAssertTrue(routineButton.waitForExistence(timeout: 20), "home screen with the routine")
        shot(app, "2-home")
        routineButton.tap()

        let firstWorkingSet = app.buttons["Set 1"].firstMatch
        XCTAssertTrue(firstWorkingSet.waitForExistence(timeout: 20), "first exercise page")
        shot(app, "3-exercise")
        firstWorkingSet.tap()

        let log = app.buttons["Log set"]
        XCTAssertTrue(log.waitForExistence(timeout: 10))
        shot(app, "4-set-editor")
        log.tap()

        let skip = app.buttons["Skip"]
        XCTAssertTrue(skip.waitForExistence(timeout: 10), "rest timer")
        sleep(2)
        shot(app, "5-rest")
        skip.tap()

        XCTAssertTrue(app.buttons["Set 1, logged"].firstMatch.waitForExistence(timeout: 10), "set shows as logged")
        shot(app, "6-logged")

        // Overview page (first page): swipe back to it and finish.
        for _ in 0..<3 where !app.buttons["Finish"].exists { app.swipeRight() }
        XCTAssertTrue(app.buttons["Finish"].waitForExistence(timeout: 5))
        shot(app, "7-overview")
        app.buttons["Finish"].tap()

        XCTAssertTrue(app.staticTexts["Workout saved"].waitForExistence(timeout: 20), "summary")
        shot(app, "8-summary")
        app.buttons["Done"].tap()
    }

    private func shot(_ app: XCUIApplication, _ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot())
        a.name = name
        a.lifetime = .keepAlways
        add(a)
    }
}

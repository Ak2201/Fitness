// swift-tools-version:5.10
import PackageDescription

// Pure logic for the FitPlan watch app (models, units, set logic, rest timer, outbox, API client).
// Runs and tests on the Mac with `swift test`, so most of the app is checked without a simulator.
let package = Package(
    name: "FitPlanCore",
    platforms: [.watchOS(.v10), .macOS(.v14)],
    products: [.library(name: "FitPlanCore", targets: ["FitPlanCore"])],
    targets: [
        .target(name: "FitPlanCore"),
        .testTarget(name: "FitPlanCoreTests", dependencies: ["FitPlanCore"]),
    ]
)

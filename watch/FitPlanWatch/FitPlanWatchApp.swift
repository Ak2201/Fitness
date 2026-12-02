import SwiftUI

@main
struct FitPlanWatchApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(model)
                .tint(.brand)
                .task { await model.launch() }
        }
    }
}

extension Color {
    /// Our orange accent (same as the web app's --brand).
    static let brand = Color(red: 0.906, green: 0.314, blue: 0.0)
    /// Background of a logged set row.
    static let done = Color(red: 0.16, green: 0.42, blue: 0.27)
}

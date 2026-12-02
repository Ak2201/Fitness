import FitPlanCore
import SwiftUI

struct RootView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        switch model.screen {
        case .launching:
            ProgressView()
        case .pairing:
            PairView()
        case .home:
            NavigationStack { HomeView() }
        case .workout:
            WorkoutView()
        case let .summary(summary):
            SummaryView(summary: summary)
        }
    }
}

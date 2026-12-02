import Foundation

enum AppConfig {
    /// The FitPlan server, from Info.plist (set in Config/Watch.xcconfig).
    static var baseURL: URL {
        let raw = Bundle.main.object(forInfoDictionaryKey: "FitPlanAPIBaseURL") as? String ?? ""
        return URL(string: raw) ?? URL(string: "https://fitness-pink-kappa.vercel.app")!
    }
}

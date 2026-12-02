import SwiftUI

/// First run (or after being signed out): type the code from More → Apple Watch in the FitPlan web app.
struct PairView: View {
    @EnvironmentObject var model: AppModel
    @State private var code = PairView.debugCode
#if DEBUG
    /// UI tests pass the pairing code in (typing on the watch simulator isn't reliable).
    static let debugCode = ProcessInfo.processInfo.environment["FITPLAN_PAIR_CODE"] ?? ""
#else
    static let debugCode = ""
#endif

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text("FitPlan")
                    .font(.title3.bold())
                    .foregroundStyle(Color.brand)
                Text("On your phone, open FitPlan → More → Apple Watch and get a pairing code.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                TextField("Code", text: $code)
                    .textInputAutocapitalization(.characters)
                    .autocorrectionDisabled()
                    .accessibilityLabel("Pairing code")
                Button {
                    Task { await model.pair(code: code) }
                } label: {
                    if model.busy { ProgressView() } else { Text("Pair").bold().frame(maxWidth: .infinity) }
                }
                .buttonStyle(.borderedProminent)
                .tint(.brand)
                .disabled(model.busy || code.filter { $0.isLetter || $0.isNumber }.count < 8)
                if let m = model.message {
                    Text(m).font(.footnote).foregroundStyle(.red)
                }
            }
        }
    }
}

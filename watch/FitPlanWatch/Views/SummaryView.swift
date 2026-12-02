import FitPlanCore
import SwiftUI

struct SummaryView: View {
    @EnvironmentObject var model: AppModel
    let summary: Summary

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Label("Workout saved", systemImage: "checkmark.circle.fill")
                    .font(.headline)
                    .foregroundStyle(Color.brand)
                Text(summary.name).font(.title3.bold())
                if let d = summary.durationSeconds {
                    stat("Time", UnitMath.formatDuration(d))
                }
                stat("Sets", "\(summary.sets)")
                stat("Volume", UnitMath.formatVolume(summary.volumeKg, model.home?.units.weight ?? .kg))
                if !summary.records.isEmpty {
                    Text("Records").font(.headline).padding(.top, 4)
                    ForEach(summary.records, id: \.self) { r in
                        Label {
                            VStack(alignment: .leading) {
                                Text(r.exercise).font(.footnote.bold())
                                Text(r.label).font(.footnote).foregroundStyle(.secondary)
                            }
                        } icon: {
                            Image(systemName: "trophy.fill").foregroundStyle(.yellow)
                        }
                    }
                }
                Button("Done") { Task { await model.closeSummary() } }
                    .buttonStyle(.borderedProminent)
                    .tint(.brand)
                    .padding(.top, 6)
            }
        }
    }

    private func stat(_ label: String, _ value: String) -> some View {
        HStack {
            Text(label).foregroundStyle(.secondary)
            Spacer()
            Text(value).monospacedDigit()
        }
    }
}

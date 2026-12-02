import FitPlanCore
import SwiftUI

/// Rest between sets: countdown ring, ±15 s, Skip, and what's next. The watch taps your wrist when it ends.
struct RestView: View {
    @EnvironmentObject var model: AppModel

    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.5)) { ctx in
            VStack(spacing: 6) {
                ZStack {
                    Circle().stroke(Color.gray.opacity(0.3), lineWidth: 8)
                    Circle()
                        .trim(from: 0, to: 1 - model.rest.progress(now: ctx.date))
                        .stroke(Color.brand, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                        .rotationEffect(.degrees(-90))
                    VStack(spacing: 0) {
                        Text("Rest").font(.caption2).foregroundStyle(.secondary)
                        Text(UnitMath.formatDuration(model.rest.remaining(now: ctx.date)))
                            .font(.system(.title2, design: .rounded).monospacedDigit().bold())
                    }
                }
                .frame(width: 96, height: 96)
                .accessibilityElement(children: .combine)
                if let label = model.restLabel {
                    Text(label).font(.caption2).multilineTextAlignment(.center).lineLimit(2)
                }
                HStack {
                    Button("−15") { model.adjustRest(by: -15) }
                    Button("+15") { model.adjustRest(by: 15) }
                }
                .font(.footnote.monospacedDigit())
                Button("Skip") { model.stopRest() }
                    .buttonStyle(.borderedProminent)
                    .tint(.brand)
                    .font(.footnote.bold())
            }
        }
    }
}

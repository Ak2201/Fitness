import FitPlanCore
import SwiftUI

/// The live workout: an overview page, then one page per exercise. Rest shows on top when it's running.
struct WorkoutView: View {
    @EnvironmentObject var model: AppModel
    @State private var page = 1
    @State private var editing: SetRef?

    var body: some View {
        if let state = model.logger {
            TabView(selection: $page) {
                OverviewPage(state: state).tag(0)
                ForEach(Array(state.exercises.enumerated()), id: \.element.slug) { i, _ in
                    ExercisePage(index: i, editing: $editing).tag(i + 1)
                }
            }
            .tabViewStyle(.page)
            .sheet(item: $editing) { ref in
                SetEditor(ref: ref) { editing = nil }
            }
            .fullScreenCover(isPresented: Binding(get: { model.rest.endsAt != nil }, set: { if !$0 { model.stopRest() } })) {
                RestView()
            }
            .onAppear { page = (model.focus?.exercise ?? 0) + 1 }
            .onChange(of: model.focus) { _, next in
                guard let next else { return }
                withAnimation { page = next.exercise + 1 }
            }
        } else {
            ProgressView()
        }
    }
}

/// Time, heart rate, calories, sets done; Finish and Discard.
struct OverviewPage: View {
    @EnvironmentObject var model: AppModel
    let state: LoggerState
    @State private var confirmDiscard = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text(state.workout.name).font(.headline).lineLimit(2)
                TimelineView(.periodic(from: .now, by: 1)) { ctx in
                    let start = state.workout.startDate ?? ctx.date
                    Text(UnitMath.formatDuration(Int(ctx.date.timeIntervalSince(start))))
                        .font(.system(.title, design: .rounded).monospacedDigit())
                        .foregroundStyle(Color.brand)
                }
                HStack(spacing: 12) {
                    Label(model.health.heartRate.map { "\($0)" } ?? "--", systemImage: "heart.fill").foregroundStyle(.red)
                    Label("\(model.health.activeKcal)", systemImage: "flame.fill").foregroundStyle(.orange)
                }
                .font(.footnote.monospacedDigit())
                let stats = state.stats
                Text("\(stats.sets) sets · \(UnitMath.formatVolume(stats.volumeKg, state.units.weight))")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if model.pendingSets > 0 {
                    Text("\(model.pendingSets) waiting to send").font(.footnote).foregroundStyle(.orange)
                }
                Button {
                    Task { await model.finish() }
                } label: {
                    if model.busy { ProgressView() } else { Text("Finish").bold().frame(maxWidth: .infinity) }
                }
                .buttonStyle(.borderedProminent)
                .tint(.brand)
                .disabled(model.busy)
                Button("Discard workout", role: .destructive) { confirmDiscard = true }
                    .font(.footnote)
                if let m = model.message {
                    Text(m).font(.footnote).foregroundStyle(.red)
                }
            }
        }
        .confirmationDialog("Discard this workout? Its logged sets are deleted.", isPresented: $confirmDiscard) {
            Button("Discard", role: .destructive) { Task { await model.discard() } }
            Button("Keep", role: .cancel) {}
        }
    }
}

/// One exercise: its sets (type · previous · this time · ✓) and "Add set".
struct ExercisePage: View {
    @EnvironmentObject var model: AppModel
    let index: Int
    @Binding var editing: SetRef?

    var body: some View {
        if let state = model.logger, state.exercises.indices.contains(index) {
            let ex = state.exercises[index]
            ScrollView {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 4) {
                        if ex.supersetGroup != nil {
                            Image(systemName: "link").font(.caption2).foregroundStyle(Color.brand).accessibilityLabel("Superset")
                        }
                        Text(ex.name).font(.headline).lineLimit(2)
                    }
                    if let note = ex.note {
                        Text(note).font(.caption2).foregroundStyle(.secondary).lineLimit(2)
                    }
                    ForEach(ex.sets, id: \.setNumber) { s in
                        SetRow(set: s, exercise: ex, units: state.units, label: label(for: s, in: ex), isNext: model.focus == SetRef(exercise: index, setNumber: s.setNumber)) {
                            editing = SetRef(exercise: index, setNumber: s.setNumber)
                        }
                    }
                    Button {
                        editing = model.addSet(exercise: index)
                    } label: {
                        Label("Add set", systemImage: "plus").font(.footnote)
                    }
                    .padding(.top, 2)
                }
            }
        }
    }

    /// "W" for warm-ups, else the working-set number ("1", "2", …), like the web logger.
    private func label(for s: WatchSet, in ex: WatchExercise) -> String {
        if s.setType == .warmup { return "W" }
        let n = ex.sets.filter { $0.setType != .warmup && $0.setNumber <= s.setNumber }.count
        return s.setType == .normal ? "\(n)" : "\(n)\(s.setType.short)"
    }
}

struct SetRow: View {
    let set: WatchSet
    let exercise: WatchExercise
    let units: Units
    let label: String
    let isNext: Bool
    let tap: () -> Void

    var body: some View {
        Button(action: tap) {
            HStack(spacing: 6) {
                Text(label)
                    .font(.footnote.bold().monospacedDigit())
                    .foregroundStyle(set.setType == .warmup ? .orange : .primary)
                    .frame(width: 24, alignment: .leading)
                VStack(alignment: .leading, spacing: 0) {
                    let shown = set.saved ?? set.target
                    Text(shown.map { units.describe($0, type: exercise.trackingType) } ?? "Tap to log")
                        .font(.footnote.monospacedDigit())
                        .foregroundStyle(set.saved == nil && set.target == nil ? .secondary : .primary)
                    if set.saved == nil, let p = set.previous {
                        Text("Last: \(units.describe(p, type: exercise.trackingType))").font(.caption2).foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: set.saved != nil ? "checkmark.circle.fill" : "circle")
                    .foregroundStyle(set.saved != nil ? Color.green : .secondary)
            }
            .padding(.vertical, 6)
            .padding(.horizontal, 8)
            .background(RoundedRectangle(cornerRadius: 10).fill(set.saved != nil ? Color.done.opacity(0.6) : Color.gray.opacity(0.18)))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(isNext ? Color.brand : .clear, lineWidth: 1.5))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Set \(label)\(set.saved != nil ? ", logged" : "")")
    }
}

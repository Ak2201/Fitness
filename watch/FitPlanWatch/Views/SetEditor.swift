import FitPlanCore
import SwiftUI

/**
 Edit one set with the Digital Crown: tap a value to pick it, turn the Crown (or use − / +), then Log.
 Values are shown in your units and stored in kg and metres.
 */
struct SetEditor: View {
    @EnvironmentObject var model: AppModel
    let ref: SetRef
    let close: () -> Void

    @State private var weight = 0.0
    @State private var reps = 0.0
    @State private var distance = 0.0
    @State private var seconds = 0.0
    @State private var field: SetField = .weight
    @State private var loaded = false
    @State private var hasWeight = false

    var body: some View {
        if let state = model.logger, state.exercises.indices.contains(ref.exercise),
           let set = state.exercises[ref.exercise].sets.first(where: { $0.setNumber == ref.setNumber }) {
            let ex = state.exercises[ref.exercise]
            let units = state.units
            ScrollView {
                VStack(spacing: 6) {
                    Text("\(ex.name) · set \(ref.setNumber)").font(.footnote.bold()).lineLimit(1)
                    if set.saved == nil {
                        Picker("Type", selection: Binding(get: { set.setType }, set: { model.setType(ref, $0) })) {
                            ForEach(SetType.allCases, id: \.self) { Text($0.label).tag($0) }
                        }
                        .frame(height: 40)
                    }
                    HStack(spacing: 6) {
                        ForEach(ex.trackingType.fields, id: \.self) { f in
                            valueTile(f, ex: ex, units: units)
                        }
                    }
                    HStack {
                        Button { nudge(-1, ex: ex, units: units) } label: { Image(systemName: "minus") }
                        Button { nudge(1, ex: ex, units: units) } label: { Image(systemName: "plus") }
                    }
                    Button {
                        model.log(ref, values: values(ex: ex, units: units))
                        close()
                    } label: {
                        Text(set.saved == nil ? "Log set" : "Update").bold().frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(.brand)
                    .disabled(!ex.trackingType.isComplete(values(ex: ex, units: units)))
                    if set.saved != nil {
                        Button("Undo log", role: .destructive) {
                            model.unlog(ref)
                            close()
                        }
                        .font(.footnote)
                    }
                }
            }
            .focusable()
            .digitalCrownRotation(crownBinding, from: 0, through: upperBound(units: units, ex: ex), by: step(units: units, ex: ex),
                                  sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
            .onAppear { if !loaded { load(state.prefill(ref), ex: ex, units: units) } }
        }
    }

    private func valueTile(_ f: SetField, ex: WatchExercise, units: Units) -> some View {
        Button { field = f } label: {
            VStack(spacing: 0) {
                Text(display(f, units: units, ex: ex)).font(.title3.bold().monospacedDigit()).lineLimit(1).minimumScaleFactor(0.6)
                Text(caption(f, units: units, ex: ex)).font(.caption2).foregroundStyle(.secondary)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
            .background(RoundedRectangle(cornerRadius: 8).stroke(field == f ? Color.brand : Color.gray.opacity(0.4), lineWidth: field == f ? 2 : 1))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(caption(f, units: units, ex: ex)) \(display(f, units: units, ex: ex))")
    }

    private var crownBinding: Binding<Double> {
        switch field {
        case .weight: return Binding(get: { weight }, set: { weight = $0; hasWeight = true })
        case .reps: return $reps
        case .distance: return $distance
        case .duration: return $seconds
        }
    }

    private func step(units: Units, ex: WatchExercise) -> Double {
        switch field {
        case .weight: return UnitMath.weightStep(units.weight)
        case .reps: return 1
        case .distance: return UnitMath.distanceStep(units.distance, ex.trackingType.distanceScale ?? .long)
        case .duration: return Double(UnitMath.durationStep)
        }
    }

    private func upperBound(units: Units, ex: WatchExercise) -> Double {
        switch field {
        case .weight: return units.weight == .kg ? 1000 : 2200
        case .reps: return 100
        case .distance: return (ex.trackingType.distanceScale ?? .long) == .long ? 1000 : 10000
        case .duration: return 86400
        }
    }

    private func nudge(_ dir: Double, ex: WatchExercise, units: Units) {
        let b = crownBinding
        b.wrappedValue = min(upperBound(units: units, ex: ex), max(0, b.wrappedValue + dir * step(units: units, ex: ex)))
    }

    private func display(_ f: SetField, units: Units, ex: WatchExercise) -> String {
        switch f {
        case .weight: return hasWeight ? UnitMath.formatNumber(weight) : "–"
        case .reps: return "\(Int(reps))"
        case .distance: return UnitMath.formatNumber(distance)
        case .duration: return UnitMath.formatDuration(Int(seconds))
        }
    }

    private func caption(_ f: SetField, units: Units, ex: WatchExercise) -> String {
        switch f {
        case .weight:
            switch ex.trackingType.weight {
            case .added: return "+\(units.weight.rawValue)"
            case .assist: return "−\(units.weight.rawValue)"
            default: return units.weight.rawValue
            }
        case .reps: return "reps"
        case .distance: return UnitMath.distanceLabel(units.distance, ex.trackingType.distanceScale ?? .long)
        case .duration: return "time"
        }
    }

    private func load(_ v: SetValues, ex: WatchExercise, units: Units) {
        loaded = true
        hasWeight = v.weightKg != nil
        weight = v.weightKg.map { UnitMath.displayWeight($0, units.weight) } ?? 0
        reps = Double(v.reps ?? 0)
        distance = v.distanceM.map { UnitMath.displayDistance($0, units.distance, ex.trackingType.distanceScale ?? .long) } ?? 0
        seconds = Double(v.durationSeconds ?? 0)
        field = ex.trackingType.fields.first ?? .reps
        if ex.trackingType.weight == .load && !hasWeight { field = .weight }
    }

    private func values(ex: WatchExercise, units: Units) -> SetValues {
        let scale = ex.trackingType.distanceScale ?? .long
        return ex.trackingType.keep(SetValues(
            weightKg: hasWeight || ex.trackingType.weight != .load ? UnitMath.weightInputToKg(weight, units.weight) : nil,
            reps: ex.trackingType.hasReps ? Int(reps.rounded()) : nil,
            durationSeconds: ex.trackingType.hasDuration ? Int(seconds.rounded()) : nil,
            distanceM: ex.trackingType.distanceScale != nil ? UnitMath.distanceInputToM(distance, units.distance, scale) : nil
        ))
    }
}

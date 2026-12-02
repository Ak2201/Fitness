import Foundation

/// Display and input conversions, identical to src/lib/units (checked by tests/fixtures/units-parity.json).
/// Storage never changes: kg (2 dp) and metres (2 dp).
public enum DistanceScale: String, Sendable { case long, short }

public enum UnitMath {
    public static let kgPerLb = 0.45359237
    public static let mPerMi = 1609.344
    public static let mPerYd = 0.9144
    public static let lbStep = 0.25

    /// JavaScript's Math.round (halves go up) with the same epsilon nudge as the web app.
    static func round(_ n: Double, _ dp: Int) -> Double {
        let f = pow(10, Double(dp))
        let sign: Double = n > 0 ? 1 : (n < 0 ? -1 : 0)
        return jsRound((n + Double.ulpOfOne * sign) * f) / f
    }
    static func jsRound(_ x: Double) -> Double { (x + 0.5).rounded(.down) }
    static func snap(_ n: Double, _ step: Double) -> Double { round(jsRound(n / step) * step, 4) }

    public static func displayWeight(_ kg: Double, _ unit: WeightUnit) -> Double {
        unit == .kg ? round(kg, 2) : snap(kg / kgPerLb, lbStep)
    }
    public static func weightInputToKg(_ value: Double, _ unit: WeightUnit) -> Double {
        unit == .kg ? round(value, 2) : round(snap(value, lbStep) * kgPerLb, 2)
    }
    static func metresPer(_ unit: DistanceUnit, _ scale: DistanceScale) -> Double {
        scale == .long ? (unit == .km ? 1000 : mPerMi) : (unit == .km ? 1 : mPerYd)
    }
    public static func displayDistance(_ m: Double, _ unit: DistanceUnit, _ scale: DistanceScale) -> Double {
        round(m / metresPer(unit, scale), scale == .long ? 2 : 1)
    }
    public static func distanceInputToM(_ value: Double, _ unit: DistanceUnit, _ scale: DistanceScale) -> Double {
        round(value * metresPer(unit, scale), 2)
    }
    public static func distanceLabel(_ unit: DistanceUnit, _ scale: DistanceScale) -> String {
        scale == .long ? unit.rawValue : (unit == .km ? "m" : "yd")
    }

    /// "135", "62.5", "1.25": at most 2 decimals, no trailing zeros.
    public static func formatNumber(_ n: Double) -> String {
        let r = round(n, 2)
        if r == r.rounded() { return String(Int(r)) }
        var s = String(format: "%.2f", r)
        while s.hasSuffix("0") { s.removeLast() }
        return s
    }
    /// "1:30", "0:05", "1:02:03".
    public static func formatDuration(_ seconds: Int) -> String {
        let s = max(0, seconds)
        let h = s / 3600, m = (s % 3600) / 60, sec = s % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, sec) : String(format: "%d:%02d", m, sec)
    }
    public static func formatVolume(_ kg: Double, _ unit: WeightUnit) -> String {
        let v = Int(jsRound(unit == .kg ? kg : kg / kgPerLb))
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "en_US")
        return "\(f.string(from: NSNumber(value: v)) ?? String(v)) \(unit.rawValue)"
    }

    /// One Digital Crown click while editing a value, in the user's unit.
    public static func weightStep(_ unit: WeightUnit) -> Double { unit == .kg ? 1.25 : 2.5 }
    public static func distanceStep(_ unit: DistanceUnit, _ scale: DistanceScale) -> Double { scale == .long ? 0.05 : 5 }
    public static let durationStep = 5
}

public extension Units {
    /// "60 kg", "135 lb" (assisted: "−20 kg"; added: "+10 kg").
    func weight(_ kg: Double, kind: TrackingType.WeightKind = .load) -> String {
        let n = UnitMath.formatNumber(UnitMath.displayWeight(kg, weight))
        switch kind {
        case .load: return "\(n) \(weight.rawValue)"
        case .added: return "+\(n) \(weight.rawValue)"
        case .assist: return "−\(n) \(weight.rawValue)"
        }
    }

    /// A compact one-line description of a set's values: "60 kg × 8", "1:30", "5 km · 25:00".
    func describe(_ v: SetValues, type: TrackingType) -> String {
        var parts: [String] = []
        if let kind = type.weight, let kg = v.weightKg, !(kind != .load && kg == 0) { parts.append(weight(kg, kind: kind)) }
        if type.hasReps, let r = v.reps { parts.append(parts.isEmpty ? "\(r) reps" : "× \(r)") }
        if let scale = type.distanceScale, let m = v.distanceM {
            parts.append("\(UnitMath.formatNumber(UnitMath.displayDistance(m, distance, scale))) \(UnitMath.distanceLabel(distance, scale))")
        }
        if type.hasDuration, let s = v.durationSeconds { parts.append(UnitMath.formatDuration(s)) }
        if parts.isEmpty { return "–" }
        return type.hasReps ? parts.joined(separator: " ") : parts.joined(separator: " · ")
    }
}

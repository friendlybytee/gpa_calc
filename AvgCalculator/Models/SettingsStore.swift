import Foundation
import Observation

@Observable
final class SettingsStore {
    private enum Keys {
        static let roundingThreshold = "avg_calc.rounding_threshold"
        static let customWeights = "avg_calc.custom_weights"
        static let quickGrades = "avg_calc.quick_grades"
        static let presetsSeeded = "avg_calc.presets_seeded"
    }

    private let defaults: UserDefaults

    var roundingThreshold: Double {
        didSet {
            let clamped = GradeEngine.clampedThreshold(roundingThreshold)
            if abs(clamped - roundingThreshold) > 1e-6 {
                roundingThreshold = clamped
                return
            }
            defaults.set(clamped, forKey: Keys.roundingThreshold)
        }
    }

    var customWeights: [Double] {
        didSet {
            defaults.set(customWeights, forKey: Keys.customWeights)
        }
    }

    var quickGrades: [GradeItem] {
        didSet {
            if let data = try? JSONEncoder().encode(quickGrades) {
                defaults.set(data, forKey: Keys.quickGrades)
            }
        }
    }

    var presetsSeeded: Bool {
        didSet {
            defaults.set(presetsSeeded, forKey: Keys.presetsSeeded)
        }
    }

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults

        if defaults.object(forKey: Keys.roundingThreshold) != nil {
            self.roundingThreshold = GradeEngine.clampedThreshold(
                defaults.double(forKey: Keys.roundingThreshold)
            )
        } else {
            self.roundingThreshold = GradeEngine.defaultThreshold
        }

        if let storedWeights = defaults.array(forKey: Keys.customWeights) as? [Double] {
            self.customWeights = Self.cleanCustomWeights(storedWeights)
        } else {
            self.customWeights = []
        }

        if let data = defaults.data(forKey: Keys.quickGrades),
           let decoded = try? JSONDecoder().decode([GradeItem].self, from: data) {
            self.quickGrades = decoded
        } else {
            self.quickGrades = []
        }

        self.presetsSeeded = defaults.bool(forKey: Keys.presetsSeeded)
    }

    var allAvailableWeights: [Double] {
        var combined = GradeEngine.standardWeights
        for w in customWeights {
            if !combined.contains(where: { abs($0 - w) < 1e-4 }) {
                combined.append(w)
            }
        }
        return combined.sorted()
    }

    func addCustomWeight(_ rawWeight: Double) -> Double {
        let normalized = GradeEngine.normalizedWeight(rawWeight)
        let isStandard = GradeEngine.standardWeights.contains { abs($0 - normalized) < 1e-4 }
        if !isStandard && !customWeights.contains(where: { abs($0 - normalized) < 1e-4 }) {
            customWeights = (customWeights + [normalized]).sorted()
        }
        return normalized
    }

    func removeCustomWeight(_ weight: Double) {
        customWeights.removeAll { abs($0 - weight) < 1e-4 }
    }

    func isStandardWeight(_ weight: Double) -> Bool {
        GradeEngine.standardWeights.contains { abs($0 - weight) < 1e-4 }
    }

    private static func cleanCustomWeights(_ weights: [Double]) -> [Double] {
        var result: [Double] = []
        for w in weights {
            let norm = GradeEngine.normalizedWeight(w)
            let isStandard = GradeEngine.standardWeights.contains { abs($0 - norm) < 1e-4 }
            if !isStandard && !result.contains(where: { abs($0 - norm) < 1e-4 }) {
                result.append(norm)
            }
        }
        return result.sorted()
    }
}

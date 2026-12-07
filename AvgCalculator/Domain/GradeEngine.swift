import Foundation

nonisolated struct GradeItem: Identifiable, Hashable, Codable, Sendable {
    let id: UUID
    var value: Int
    var weight: Double
    var label: String?
    var createdAt: Date

    init(
        id: UUID = UUID(),
        value: Int,
        weight: Double = 1.0,
        label: String? = nil,
        createdAt: Date = Date()
    ) {
        self.id = id
        self.value = min(5, max(2, value))
        self.weight = max(0.01, weight)
        self.label = label
        self.createdAt = createdAt
    }
}

nonisolated struct GradeSummary: Equatable, Sendable {
    let weightedAverage: Double
    let roundedGrade: Int
    let totalCount: Int
    let totalWeight: Double
    let threshold: Double
    let nextGrade: Int?
    let requiredAverageForNextGrade: Double?
    let distanceToNextGrade: Double?
    let marginAboveCurrentThreshold: Double?
}

nonisolated struct TargetRequirement: Identifiable, Equatable, Sendable {
    var id: String { "\(targetGrade)-\(gradeToAdd)-\(String(format: "%.4f", weight))" }
    let targetGrade: Int
    let gradeToAdd: Int
    let weight: Double
    let countNeeded: Int
    let resultingAverage: Double
}

nonisolated struct SubjectsOverallSummary: Equatable, Sendable {
    let subjectCountWithGrades: Int
    let totalSubjectsCount: Int
    let averageOfRoundedGrades: Double?
    let averageOfExactAverages: Double?
    let gradeDistribution: [Int: Int]
}

nonisolated enum GradeEngine {
    static let standardWeights: [Double] = [1.0, 1.2, 1.3, 1.5, 2.0, 3.0]
    static let commonThresholds: [Double] = [0.50, 0.55, 0.60, 0.65, 0.70, 0.75]
    static let defaultThreshold: Double = 0.60
    static let minThreshold: Double = 0.01
    static let maxThreshold: Double = 0.99
    static let epsilon: Double = 1e-9

    static func clampedThreshold(_ value: Double) -> Double {
        let clamped = min(maxThreshold, max(minThreshold, value))
        return (clamped * 100.0).rounded() / 100.0
    }

    static func normalizedWeight(_ value: Double) -> Double {
        let clamped = min(20.0, max(0.1, value))
        return (clamped * 100.0).rounded() / 100.0
    }

    static func weightedAverage(of items: [GradeItem]) -> Double? {
        guard !items.isEmpty else { return nil }
        var weightedSum = 0.0
        var totalWeight = 0.0
        for item in items {
            guard item.weight > 0 else { continue }
            weightedSum += Double(item.value) * item.weight
            totalWeight += item.weight
        }
        guard totalWeight > 0 else { return nil }
        return weightedSum / totalWeight
    }

    static func roundedGrade(for average: Double, threshold: Double) -> Int {
        let t = clampedThreshold(threshold)
        if average + epsilon >= 5.0 { return 5 }
        if average <= 2.0 { return 2 }

        let base = floor(average)
        let fractional = average - base
        if fractional + epsilon >= t {
            return min(5, max(2, Int(base) + 1))
        } else {
            return min(5, max(2, Int(base)))
        }
    }

    static func requiredAverage(for targetGrade: Int, threshold: Double) -> Double {
        let clampedGrade = min(5, max(2, targetGrade))
        if clampedGrade <= 2 { return 2.0 }
        return Double(clampedGrade - 1) + clampedThreshold(threshold)
    }

    static func summarize(_ items: [GradeItem], threshold: Double) -> GradeSummary? {
        guard let avg = weightedAverage(of: items) else { return nil }
        let t = clampedThreshold(threshold)
        let rounded = roundedGrade(for: avg, threshold: t)
        let totalWeight = items.reduce(0.0) { $0 + max(0, $1.weight) }

        let nextGrade: Int? = rounded < 5 ? rounded + 1 : nil
        let reqNext: Double? = nextGrade.map { requiredAverage(for: $0, threshold: t) }
        let distNext: Double? = reqNext.map { max(0.0, $0 - avg) }

        let marginCurrent: Double? = rounded > 2
            ? max(0.0, avg - requiredAverage(for: rounded, threshold: t))
            : nil

        return GradeSummary(
            weightedAverage: avg,
            roundedGrade: rounded,
            totalCount: items.count,
            totalWeight: totalWeight,
            threshold: t,
            nextGrade: nextGrade,
            requiredAverageForNextGrade: reqNext,
            distanceToNextGrade: distNext,
            marginAboveCurrentThreshold: marginCurrent
        )
    }

    static func gradesNeeded(
        currentItems: [GradeItem],
        targetGrade: Int,
        addingGrade: Int,
        weight: Double,
        threshold: Double,
        maxCount: Int = 99
    ) -> TargetRequirement? {
        guard !currentItems.isEmpty else { return nil }
        guard (3...5).contains(targetGrade), (2...5).contains(addingGrade), weight > 0 else {
            return nil
        }

        let t = clampedThreshold(threshold)
        let currentSum = currentItems.reduce(0.0) { $0 + Double($1.value) * $1.weight }
        let currentWeight = currentItems.reduce(0.0) { $0 + $1.weight }
        guard currentWeight > 0 else { return nil }

        let currentAverage = currentSum / currentWeight
        let req = requiredAverage(for: targetGrade, threshold: t)

        // Already at or above target
        if currentAverage + epsilon >= req {
            return nil
        }

        // Cannot reach required average if addingGrade is not strictly greater than req
        let g = Double(addingGrade)
        guard g - req > epsilon else {
            return nil
        }

        let numerator = req * currentWeight - currentSum
        let denominator = weight * (g - req)
        var count = max(1, Int(ceil((numerator - epsilon) / denominator)))

        // Adjust defensively for floating-point boundaries
        while count > 1 {
            let prevAvg = (currentSum + Double(count - 1) * g * weight) / (currentWeight + Double(count - 1) * weight)
            if prevAvg + epsilon >= req {
                count -= 1
            } else {
                break
            }
        }
        while count <= maxCount {
            let candidateAvg = (currentSum + Double(count) * g * weight) / (currentWeight + Double(count) * weight)
            if candidateAvg + epsilon >= req {
                return TargetRequirement(
                    targetGrade: targetGrade,
                    gradeToAdd: addingGrade,
                    weight: weight,
                    countNeeded: count,
                    resultingAverage: candidateAvg
                )
            }
            count += 1
        }

        return nil
    }

    static func recommendations(
        currentItems: [GradeItem],
        targetGrade: Int,
        threshold: Double,
        activeWeight: Double
    ) -> [TargetRequirement] {
        guard !currentItems.isEmpty, (3...5).contains(targetGrade) else { return [] }

        var results: [TargetRequirement] = []
        let candidateGrades: [Int] = targetGrade <= 4 ? [5, 4] : [5]
        let normalizedActive = normalizedWeight(activeWeight)
        let hasDistinctActiveWeight = abs(normalizedActive - 1.0) > 1e-4

        for grade in candidateGrades {
            if let standardReq = gradesNeeded(
                currentItems: currentItems,
                targetGrade: targetGrade,
                addingGrade: grade,
                weight: 1.0,
                threshold: threshold
            ) {
                results.append(standardReq)
            }
            if hasDistinctActiveWeight,
               let weightedReq = gradesNeeded(
                   currentItems: currentItems,
                   targetGrade: targetGrade,
                   addingGrade: grade,
                   weight: normalizedActive,
                   threshold: threshold
               ) {
                results.append(weightedReq)
            }
        }

        return results
    }

    static func availableTargetGrades(for summary: GradeSummary?) -> [Int] {
        guard let summary, summary.roundedGrade < 5 else { return [] }
        return Array((summary.roundedGrade + 1)...5)
    }

    static func overallSummary(
        subjectGrades: [[GradeItem]],
        threshold: Double
    ) -> SubjectsOverallSummary {
        var roundedGrades: [Int] = []
        var exactAverages: [Double] = []
        var distribution: [Int: Int] = [5: 0, 4: 0, 3: 0, 2: 0]

        for items in subjectGrades {
            if let summary = summarize(items, threshold: threshold) {
                roundedGrades.append(summary.roundedGrade)
                exactAverages.append(summary.weightedAverage)
                distribution[summary.roundedGrade, default: 0] += 1
            }
        }

        let avgRounded: Double? = roundedGrades.isEmpty
            ? nil
            : Double(roundedGrades.reduce(0, +)) / Double(roundedGrades.count)
        let avgExact: Double? = exactAverages.isEmpty
            ? nil
            : exactAverages.reduce(0.0, +) / Double(exactAverages.count)

        return SubjectsOverallSummary(
            subjectCountWithGrades: roundedGrades.count,
            totalSubjectsCount: subjectGrades.count,
            averageOfRoundedGrades: avgRounded,
            averageOfExactAverages: avgExact,
            gradeDistribution: distribution
        )
    }
}

nonisolated enum GradeFormatters {
    static func formatAverage(_ value: Double) -> String {
        String(format: "%.2f", value)
    }

    static func formatThreshold(_ value: Double) -> String {
        String(format: "%.2f", GradeEngine.clampedThreshold(value))
    }

    static func formatWeight(_ weight: Double) -> String {
        let rounded = (weight * 100.0).rounded() / 100.0
        if abs(rounded - rounded.rounded()) < 1e-6 {
            return String(Int(rounded.rounded()))
        }
        let oneDecimal = (rounded * 10.0).rounded() / 10.0
        if abs(rounded - oneDecimal) < 1e-6 {
            return String(format: "%.1f", rounded)
        }
        return String(format: "%.2f", rounded)
    }

    static func parseWeight(_ raw: String) -> Double? {
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
            .replacingOccurrences(of: "×", with: "")
            .replacingOccurrences(of: "x", with: "")
            .replacingOccurrences(of: "X", with: "")
        guard let value = Double(cleaned), value.isFinite, value >= 0.1, value <= 20.0 else {
            return nil
        }
        return GradeEngine.normalizedWeight(value)
    }

    static func pluralizedGradeNoun(grade: Int, count: Int) -> String {
        let forms: (one: String, few: String, many: String)
        switch grade {
        case 5: forms = ("пятёрка", "пятёрки", "пятёрок")
        case 4: forms = ("четвёрка", "четвёрки", "четвёрок")
        case 3: forms = ("тройка", "тройки", "троек")
        case 2: forms = ("двойка", "двойки", "двоек")
        default: forms = ("оценка", "оценки", "оценок")
        }
        return pluralizeRussian(count: count, one: forms.one, few: forms.few, many: forms.many)
    }

    static func pluralizedCountLabel(count: Int, one: String, few: String, many: String) -> String {
        "\(count) \(pluralizeRussian(count: count, one: one, few: few, many: many))"
    }

    static func pluralizeRussian(count: Int, one: String, few: String, many: String) -> String {
        let absCount = abs(count)
        let mod100 = absCount % 100
        let mod10 = absCount % 10
        if (11...14).contains(mod100) {
            return many
        }
        switch mod10 {
        case 1: return one
        case 2, 3, 4: return few
        default: return many
        }
    }
}

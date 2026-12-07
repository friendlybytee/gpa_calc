import Foundation
import Testing
@testable import AvgCalculator

struct GradeEngineTests {
    @Test func emptyGradesReturnNil() {
        #expect(GradeEngine.weightedAverage(of: []) == nil)
        #expect(GradeEngine.summarize([], threshold: 0.60) == nil)
    }

    @Test func unweightedAverage() {
        let items = [
            GradeItem(value: 5, weight: 1.0),
            GradeItem(value: 4, weight: 1.0),
            GradeItem(value: 4, weight: 1.0),
            GradeItem(value: 5, weight: 1.0)
        ]
        let avg = GradeEngine.weightedAverage(of: items)
        #expect(avg == 4.5)
    }

    @Test func weightedAverageWithStandardAndCustomWeights() {
        let items = [
            GradeItem(value: 5, weight: 2.0),
            GradeItem(value: 4, weight: 1.5),
            GradeItem(value: 3, weight: 1.2),
            GradeItem(value: 5, weight: 1.3),
            GradeItem(value: 4, weight: 3.0)
        ]
        // (10 + 6 + 3.6 + 6.5 + 12) / (2 + 1.5 + 1.2 + 1.3 + 3) = 38.1 / 9.0 = 4.233333...
        let avg = GradeEngine.weightedAverage(of: items)!
        #expect(abs(avg - (38.1 / 9.0)) < 1e-9)
    }

    @Test func roundingThresholdExactBoundary() {
        // 4.60 with threshold 0.60 -> 5
        #expect(GradeEngine.roundedGrade(for: 4.60, threshold: 0.60) == 5)
        // 23 / 5 = 4.6 in binary floating point
        let items = [
            GradeItem(value: 5),
            GradeItem(value: 5),
            GradeItem(value: 5),
            GradeItem(value: 4),
            GradeItem(value: 4)
        ]
        let summary = GradeEngine.summarize(items, threshold: 0.60)!
        #expect(summary.roundedGrade == 5)
        #expect(abs(summary.weightedAverage - 4.6) < 1e-9)

        // With higher threshold 0.65, 4.60 -> 4
        #expect(GradeEngine.roundedGrade(for: 4.60, threshold: 0.65) == 4)
        // With threshold 0.50, 3.50 -> 4, 3.49 -> 3
        #expect(GradeEngine.roundedGrade(for: 3.50, threshold: 0.50) == 4)
        #expect(GradeEngine.roundedGrade(for: 3.49, threshold: 0.50) == 3)
        // Edge bounds
        #expect(GradeEngine.roundedGrade(for: 2.0, threshold: 0.60) == 2)
        #expect(GradeEngine.roundedGrade(for: 5.0, threshold: 0.60) == 5)
    }

    @Test func gradesNeededToReachTargetWithStandardAndWeighted() {
        // [4, 4, 5] -> sum 13, weight 3, avg 4.333...
        // Need avg >= 4.60 -> with 5 (x1): (13 + 5n)/(3 + n) >= 4.6 => 13 + 5n >= 13.8 + 4.6n => 0.4n >= 0.8 => n = 2
        let items = [
            GradeItem(value: 4, weight: 1.0),
            GradeItem(value: 4, weight: 1.0),
            GradeItem(value: 5, weight: 1.0)
        ]
        let reqStandard = GradeEngine.gradesNeeded(
            currentItems: items,
            targetGrade: 5,
            addingGrade: 5,
            weight: 1.0,
            threshold: 0.60
        )
        #expect(reqStandard?.countNeeded == 2)
        #expect(abs((reqStandard?.resultingAverage ?? 0) - 4.6) < 1e-9)

        // With weight 2.0: 1 five of weight 2 -> (13 + 10) / (3 + 2) = 23 / 5 = 4.60 -> n = 1
        let reqWeighted = GradeEngine.gradesNeeded(
            currentItems: items,
            targetGrade: 5,
            addingGrade: 5,
            weight: 2.0,
            threshold: 0.60
        )
        #expect(reqWeighted?.countNeeded == 1)
        #expect(abs((reqWeighted?.resultingAverage ?? 0) - 4.6) < 1e-9)
    }

    @Test func impossibleOrAlreadyReachedTargetReturnsNil() {
        let items = [GradeItem(value: 4), GradeItem(value: 4)]
        // Adding 4s can never reach 4.60
        let impossible = GradeEngine.gradesNeeded(
            currentItems: items,
            targetGrade: 5,
            addingGrade: 4,
            weight: 1.0,
            threshold: 0.60
        )
        #expect(impossible == nil)

        // Already at 4 (4.0 >= 3.60)
        let alreadyAt4 = GradeEngine.gradesNeeded(
            currentItems: items,
            targetGrade: 4,
            addingGrade: 5,
            weight: 1.0,
            threshold: 0.60
        )
        #expect(alreadyAt4 == nil)
    }

    @Test func overallSubjectsSummary() {
        let subjectA = [GradeItem(value: 5), GradeItem(value: 5), GradeItem(value: 4)] // 4.666 -> 5
        let subjectB = [GradeItem(value: 4), GradeItem(value: 4), GradeItem(value: 3)] // 3.666 -> 4
        let subjectC: [GradeItem] = [] // empty, ignored in averages

        let overall = GradeEngine.overallSummary(
            subjectGrades: [subjectA, subjectB, subjectC],
            threshold: 0.60
        )

        #expect(overall.totalSubjectsCount == 3)
        #expect(overall.subjectCountWithGrades == 2)
        #expect(overall.averageOfRoundedGrades == 4.5)
        #expect(overall.gradeDistribution[5] == 1)
        #expect(overall.gradeDistribution[4] == 1)
        #expect(overall.gradeDistribution[3] == 0)
        #expect(overall.gradeDistribution[2] == 0)
    }

    @Test func formattersAndParsing() {
        #expect(GradeFormatters.parseWeight("1,5") == 1.5)
        #expect(GradeFormatters.parseWeight("2.25") == 2.25)
        #expect(GradeFormatters.parseWeight("×3") == 3.0)
        #expect(GradeFormatters.parseWeight("0") == nil)
        #expect(GradeFormatters.parseWeight("25") == nil)
        #expect(GradeFormatters.parseWeight("abc") == nil)

        #expect(GradeFormatters.formatWeight(1.0) == "1")
        #expect(GradeFormatters.formatWeight(1.5) == "1.5")
        #expect(GradeFormatters.formatWeight(1.25) == "1.25")

        #expect(GradeFormatters.pluralizedGradeNoun(grade: 5, count: 1) == "пятёрка")
        #expect(GradeFormatters.pluralizedGradeNoun(grade: 5, count: 2) == "пятёрки")
        #expect(GradeFormatters.pluralizedGradeNoun(grade: 5, count: 5) == "пятёрок")
        #expect(GradeFormatters.pluralizedGradeNoun(grade: 5, count: 11) == "пятёрок")
        #expect(GradeFormatters.pluralizedGradeNoun(grade: 5, count: 21) == "пятёрка")
    }

    @MainActor
    @Test func settingsStoreCustomWeightsAndThreshold() {
        let suiteName = "AvgCalculatorTests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suiteName)!
        defer { defaults.removePersistentDomain(forName: suiteName) }

        let store = SettingsStore(defaults: defaults)
        #expect(store.roundingThreshold == 0.60)
        #expect(store.allAvailableWeights == [1.0, 1.2, 1.3, 1.5, 2.0, 3.0])

        store.roundingThreshold = 0.65
        _ = store.addCustomWeight(2.5)
        _ = store.addCustomWeight(1.5) // standard, should not duplicate in customWeights

        #expect(store.customWeights == [2.5])
        #expect(store.allAvailableWeights == [1.0, 1.2, 1.3, 1.5, 2.0, 2.5, 3.0])

        // Re-load from same defaults to verify persistence
        let reloaded = SettingsStore(defaults: defaults)
        #expect(reloaded.roundingThreshold == 0.65)
        #expect(reloaded.customWeights == [2.5])
    }
}

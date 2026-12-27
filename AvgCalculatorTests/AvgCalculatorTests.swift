import Foundation
import SwiftData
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

struct DnevnikOCRParserTests {
    @Test func parsesTokensCorrectly() {
        #expect(DnevnikOCRParser.parseDateToken("09.11") == "09.11")
        #expect(DnevnikOCRParser.parseDateToken("23,11") == "23.11")
        #expect(DnevnikOCRParser.parseDateToken("99.11") == nil)

        #expect(DnevnikOCRParser.parseGradeDigit("5") == 5)
        #expect(DnevnikOCRParser.parseGradeDigit("4.") == 4)
        #expect(DnevnikOCRParser.parseGradeDigit("1") == nil)
        #expect(DnevnikOCRParser.parseGradeDigit("H") == nil)

        #expect(DnevnikOCRParser.isNonGradeMarker("H") == true)
        #expect(DnevnikOCRParser.isNonGradeMarker("Н") == true)
        #expect(DnevnikOCRParser.isNonGradeMarker("Б") == true)
        #expect(DnevnikOCRParser.isNonGradeMarker("5") == false)

        #expect(DnevnikOCRParser.parseWeightToken("×1.0") == 1.0)
        #expect(DnevnikOCRParser.parseWeightToken("x1.2") == 1.2)
        #expect(DnevnikOCRParser.parseWeightToken("х2,0") == 2.0)
        #expect(DnevnikOCRParser.parseWeightToken("5") == nil)
    }

    @Test func parsesSubjectPageAndVerifiesAverage() {
        let boxes: [OCRTextBox] = [
            // Header: География + split CP: 4.69
            OCRTextBox(text: "География", minX: 0.035, maxX: 0.21, minY: 0.626, maxY: 0.644),
            OCRTextBox(text: "CP:", minX: 0.81, maxX: 0.87, minY: 0.625, maxY: 0.642),
            OCRTextBox(text: "4.69", minX: 0.875, maxX: 0.96, minY: 0.626, maxY: 0.643),
            // Cell 1: 16.11 -> 5 x1.0
            OCRTextBox(text: "16.11", minX: 0.069, maxX: 0.132, minY: 0.665, maxY: 0.677),
            OCRTextBox(text: "5", minX: 0.082, maxX: 0.120, minY: 0.681, maxY: 0.703),
            OCRTextBox(text: "x1.0", minX: 0.085, maxX: 0.151, minY: 0.705, maxY: 0.718),
            // Cell 2: 23.11 -> 5 x1.2
            OCRTextBox(text: "23.11", minX: 0.227, maxX: 0.293, minY: 0.665, maxY: 0.677),
            OCRTextBox(text: "5", minX: 0.243, maxX: 0.278, minY: 0.681, maxY: 0.702),
            OCRTextBox(text: "x1.2", minX: 0.246, maxX: 0.312, minY: 0.705, maxY: 0.718),
            // Cell 3: 30.11 -> 4 (no weight -> 1.0)
            OCRTextBox(text: "30.11", minX: 0.388, maxX: 0.451, minY: 0.665, maxY: 0.677),
            OCRTextBox(text: "4", minX: 0.400, maxX: 0.438, minY: 0.681, maxY: 0.702),
            // Cell 4: 02.12 -> H (attendance, skipped)
            OCRTextBox(text: "02.12", minX: 0.548, maxX: 0.612, minY: 0.665, maxY: 0.677),
            OCRTextBox(text: "H", minX: 0.558, maxX: 0.602, minY: 0.681, maxY: 0.702)
        ]

        let page = DnevnikOCRParser.parsePage(boxes: boxes)
        #expect(page.missingCellHints.isEmpty)
        #expect(page.subjects.count == 1)

        let geo = page.subjects[0]
        #expect(geo.subjectName == "География")
        #expect(geo.reportedAverage == 4.69)
        #expect(geo.grades.count == 3)
        #expect(geo.grades[0].value == 5 && geo.grades[0].weight == 1.0)
        #expect(geo.grades[1].value == 5 && geo.grades[1].weight == 1.2)
        #expect(geo.grades[2].value == 4 && geo.grades[2].weight == 1.0)

        if case .verified = geo.verificationStatus {
            #expect(true)
        } else {
            Issue.record("Expected verified average for География, got \(geo.verificationStatus)")
        }
    }

    @Test func emitsMissingCellHintWhenDigitIsOmitted() {
        let boxes: [OCRTextBox] = [
            OCRTextBox(text: "Алгебра", minX: 0.035, maxX: 0.17, minY: 0.203, maxY: 0.221),
            OCRTextBox(text: "CP: 4.78", minX: 0.81, maxX: 0.96, minY: 0.202, maxY: 0.221),
            OCRTextBox(text: "23.11", minX: 0.71, maxX: 0.77, minY: 0.243, maxY: 0.254),
            OCRTextBox(text: "x2.0", minX: 0.72, maxX: 0.79, minY: 0.282, maxY: 0.295)
        ]

        let page = DnevnikOCRParser.parsePage(boxes: boxes)
        #expect(page.missingCellHints.count == 1)
        #expect(page.missingCellHints[0].dateBox.text == "23.11")
    }

    @Test func mergesOverlappingPagesAndContinuationCells() {
        let page1 = ParsedOCRPage(
            subjects: [
                ParsedSubjectGrades(
                    subjectName: "Иностранный язык (английский)",
                    reportedAverage: 5.0,
                    grades: [],
                    hasClippedCells: true
                )
            ],
            leadingOrphanCells: [],
            missingCellHints: []
        )

        let page2 = ParsedOCRPage(
            subjects: [
                ParsedSubjectGrades(
                    subjectName: "История",
                    reportedAverage: 4.5,
                    grades: [
                        ParsedGradeCell(dateText: "10.11", value: 5, weight: 1.0),
                        ParsedGradeCell(dateText: "17.11", value: 4, weight: 1.0)
                    ]
                )
            ],
            leadingOrphanCells: [
                ParsedGradeCell(dateText: "12.11", value: 5, weight: 1.0),
                ParsedGradeCell(dateText: "17.11", value: 5, weight: 1.0)
            ],
            missingCellHints: []
        )

        let merged = DnevnikOCRParser.mergePages([page1, page2])
        #expect(merged.count == 2)
        #expect(merged[0].subjectName == "Иностранный язык (английский)")
        #expect(merged[0].grades.count == 2)
        #expect(merged[0].hasClippedCells == false)
        if case .verified = merged[0].verificationStatus {
            #expect(true)
        } else {
            Issue.record("Expected continuation cells to verify English subject")
        }

        // Test suffix-prefix deduplication preserving legitimate same-day duplicates
        let listA = [
            ParsedGradeCell(dateText: "30.11", value: 5, weight: 1.0),
            ParsedGradeCell(dateText: "30.11", value: 5, weight: 1.0),
            ParsedGradeCell(dateText: "02.12", value: 4, weight: 1.5)
        ]
        let listB = [
            ParsedGradeCell(dateText: "30.11", value: 5, weight: 1.0),
            ParsedGradeCell(dateText: "02.12", value: 4, weight: 1.5),
            ParsedGradeCell(dateText: "05.12", value: 5, weight: 2.0)
        ]
        let combined = DnevnikOCRParser.mergeCellLists(listA, listB)
        #expect(combined.count == 4)
        #expect(combined.last?.dateText == "05.12")
    }

    @MainActor
    @Test func importServiceCreatesAndUpdatesSubjectsInSwiftData() throws {
        let config = ModelConfiguration(isStoredInMemoryOnly: true)
        let container = try ModelContainer(
            for: Subject.self, StoredGrade.self, KeyboardPreset.self,
            configurations: config
        )
        let context = container.mainContext

        let initial = [
            ParsedSubjectGrades(
                subjectName: "Алгебра",
                reportedAverage: 4.5,
                grades: [
                    ParsedGradeCell(dateText: "10.11", value: 5, weight: 1.0),
                    ParsedGradeCell(dateText: "12.11", value: 4, weight: 1.0)
                ]
            )
        ]

        let firstResult = try DnevnikImportService.apply(
            parsedSubjects: initial,
            mode: .replaceExisting,
            in: context
        )
        #expect(firstResult.createdSubjectsCount == 1)
        #expect(firstResult.updatedSubjectsCount == 0)
        #expect(firstResult.totalGradesImported == 2)

        // Now update the same subject with a new grade in replaceExisting mode
        let updated = [
            ParsedSubjectGrades(
                subjectName: "Алгебра",
                reportedAverage: 4.67,
                grades: [
                    ParsedGradeCell(dateText: "10.11", value: 5, weight: 1.0),
                    ParsedGradeCell(dateText: "12.11", value: 4, weight: 1.0),
                    ParsedGradeCell(dateText: "15.11", value: 5, weight: 1.0)
                ]
            )
        ]

        let secondResult = try DnevnikImportService.apply(
            parsedSubjects: updated,
            mode: .replaceExisting,
            in: context
        )
        #expect(secondResult.createdSubjectsCount == 0)
        #expect(secondResult.updatedSubjectsCount == 1)
        #expect(secondResult.totalGradesImported == 3)

        let storedSubjects = try context.fetch(FetchDescriptor<Subject>())
        #expect(storedSubjects.count == 1)
        #expect(storedSubjects[0].grades.count == 3)
    }
}

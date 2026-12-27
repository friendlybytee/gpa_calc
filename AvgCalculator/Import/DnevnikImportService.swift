import Foundation
import SwiftData

nonisolated enum DnevnikImportMode: String, CaseIterable, Identifiable, Sendable {
    case replaceExisting
    case append

    var id: String { rawValue }

    var title: String {
        switch self {
        case .replaceExisting: "Обновить оценки"
        case .append: "Добавить к текущим"
        }
    }

    var descriptionText: String {
        switch self {
        case .replaceExisting: "Заменяет оценки в совпадающих предметах на актуальные со скриншота"
        case .append: "Добавляет распознанные оценки в конец существующих списков"
        }
    }
}

nonisolated struct DnevnikImportSummary: Sendable {
    let createdSubjectsCount: Int
    let updatedSubjectsCount: Int
    let totalGradesImported: Int
    let subjectLines: [String]

    var totalTouchedSubjects: Int {
        createdSubjectsCount + updatedSubjectsCount
    }
}

@MainActor
enum DnevnikImportService {
    static func apply(
        parsedSubjects: [ParsedSubjectGrades],
        mode: DnevnikImportMode,
        in modelContext: ModelContext
    ) throws -> DnevnikImportSummary {
        let descriptor = FetchDescriptor<Subject>(sortBy: [SortDescriptor(\Subject.sortOrder)])
        let existingSubjects = try modelContext.fetch(descriptor)
        var nextSortOrder = (existingSubjects.map(\.sortOrder).max() ?? -1) + 1

        var createdCount = 0
        var updatedCount = 0
        var totalGrades = 0
        var summaryLines: [String] = []

        for parsed in parsedSubjects where parsed.isSelected && !parsed.grades.isEmpty {
            let normalizedName = DnevnikOCRParser.normalizeSubjectName(parsed.subjectName)
            let matchedSubject = existingSubjects.first {
                DnevnikOCRParser.normalizeSubjectName($0.name) == normalizedName
            }

            let targetSubject: Subject
            if let existing = matchedSubject {
                targetSubject = existing
                if mode == .replaceExisting {
                    for oldGrade in existing.grades {
                        modelContext.delete(oldGrade)
                    }
                    existing.grades.removeAll()
                }
                updatedCount += 1
            } else {
                let appearance = suggestedAppearance(for: parsed.subjectName)
                let newSubject = Subject(
                    name: parsed.subjectName.trimmingCharacters(in: .whitespacesAndNewlines),
                    symbolName: appearance.symbol,
                    colorName: appearance.color,
                    sortOrder: nextSortOrder
                )
                nextSortOrder += 1
                modelContext.insert(newSubject)
                targetSubject = newSubject
                createdCount += 1
            }

            var nextIndex = targetSubject.nextOrderIndex()
            for cell in parsed.grades {
                let stored = StoredGrade(
                    value: cell.value,
                    weight: cell.weight,
                    label: cell.dateText,
                    orderIndex: nextIndex,
                    subject: targetSubject
                )
                modelContext.insert(stored)
                nextIndex += 1
                totalGrades += 1
            }

            if let avg = parsed.computedAverage {
                summaryLines.append("\(targetSubject.name) (\(GradeFormatters.formatAverage(avg)))")
            } else {
                summaryLines.append(targetSubject.name)
            }
        }

        try modelContext.save()

        return DnevnikImportSummary(
            createdSubjectsCount: createdCount,
            updatedSubjectsCount: updatedCount,
            totalGradesImported: totalGrades,
            subjectLines: summaryLines
        )
    }

    static func suggestedAppearance(for subjectName: String) -> (symbol: String, color: String) {
        let lower = DnevnikOCRParser.normalizeSubjectName(subjectName)

        if let exact = SubjectTemplate.catalog.first(where: {
            DnevnikOCRParser.normalizeSubjectName($0.name) == lower
        }) {
            return (exact.symbolName, exact.colorName)
        }

        if lower.contains("английск") || lower.contains("иностранн") || lower.contains("немецк") || lower.contains("французск") {
            return ("globe.europe.africa.fill", "pink")
        }
        if lower.contains("алгебр") { return ("x.squareroot", "indigo") }
        if lower.contains("геометр") { return ("triangle.fill", "teal") }
        if lower.contains("вероятност") || lower.contains("статистик") || lower.contains("матем") {
            return ("function", "blue")
        }
        if lower.contains("русск") { return ("textformat.abc", "red") }
        if lower.contains("литератур") { return ("book.fill", "purple") }
        if lower.contains("физик") { return ("atom", "orange") }
        if lower.contains("информат") { return ("chevron.left.forwardslash.chevron.right", "indigo") }
        if lower.contains("хим") { return ("flask.fill", "green") }
        if lower.contains("биолог") { return ("leaf.fill", "green") }
        if lower.contains("истор") { return ("building.columns.fill", "orange") }
        if lower.contains("географ") { return ("map.fill", "teal") }
        if lower.contains("обществ") { return ("person.3.fill", "blue") }
        if lower.contains("физкульт") || lower.contains("физическая культура") { return ("figure.run", "green") }
        if lower.contains("музык") { return ("music.note", "pink") }
        if lower.contains("изо") || lower.contains("искусств") { return ("paintbrush.fill", "purple") }

        return ("book.closed.fill", "blue")
    }
}

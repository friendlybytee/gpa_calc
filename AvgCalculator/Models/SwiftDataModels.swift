import Foundation
import SwiftData

nonisolated enum PresetKind: String, Codable, CaseIterable, Identifiable, Sendable {
    case weightProfile
    case quickGrade

    var id: String { rawValue }

    var title: String {
        switch self {
        case .weightProfile: "Тип работы и вес"
        case .quickGrade: "Оценка × вес"
        }
    }

    var descriptionText: String {
        switch self {
        case .weightProfile: "Выбирает коэффициент и подпись для следующих оценок"
        case .quickGrade: "Сразу добавляет выбранную оценку с нужным весом"
        }
    }
}

@Model
final class Subject {
    var id: UUID
    var name: String
    var symbolName: String
    var colorName: String
    var sortOrder: Int
    var createdAt: Date

    @Relationship(deleteRule: .cascade, inverse: \StoredGrade.subject)
    var grades: [StoredGrade]

    init(
        id: UUID = UUID(),
        name: String,
        symbolName: String = "book.closed.fill",
        colorName: String = "blue",
        sortOrder: Int = 0,
        createdAt: Date = Date(),
        grades: [StoredGrade] = []
    ) {
        self.id = id
        self.name = name
        self.symbolName = symbolName
        self.colorName = colorName
        self.sortOrder = sortOrder
        self.createdAt = createdAt
        self.grades = grades
    }

    var orderedGrades: [StoredGrade] {
        grades.sorted { lhs, rhs in
            if lhs.orderIndex != rhs.orderIndex {
                return lhs.orderIndex < rhs.orderIndex
            }
            return lhs.createdAt < rhs.createdAt
        }
    }

    var gradeItems: [GradeItem] {
        orderedGrades.map(\.asGradeItem)
    }

    func nextOrderIndex() -> Int {
        (grades.map(\.orderIndex).max() ?? -1) + 1
    }
}

@Model
final class StoredGrade {
    var id: UUID
    var value: Int
    var weight: Double
    var label: String?
    var orderIndex: Int
    var createdAt: Date
    var subject: Subject?

    init(
        id: UUID = UUID(),
        value: Int,
        weight: Double = 1.0,
        label: String? = nil,
        orderIndex: Int = 0,
        createdAt: Date = Date(),
        subject: Subject? = nil
    ) {
        self.id = id
        self.value = min(5, max(2, value))
        self.weight = GradeEngine.normalizedWeight(weight)
        self.label = label
        self.orderIndex = orderIndex
        self.createdAt = createdAt
        self.subject = subject
    }

    var asGradeItem: GradeItem {
        GradeItem(
            id: id,
            value: value,
            weight: weight,
            label: label,
            createdAt: createdAt
        )
    }
}

@Model
final class KeyboardPreset {
    var id: UUID
    var title: String
    var kindRaw: String
    var gradeValue: Int?
    var weight: Double
    var symbolName: String
    var sortOrder: Int

    init(
        id: UUID = UUID(),
        title: String,
        kind: PresetKind,
        gradeValue: Int? = nil,
        weight: Double,
        symbolName: String = "sparkles",
        sortOrder: Int = 0
    ) {
        self.id = id
        self.title = title
        self.kindRaw = kind.rawValue
        self.gradeValue = kind == .quickGrade ? min(5, max(2, gradeValue ?? 5)) : nil
        self.weight = GradeEngine.normalizedWeight(weight)
        self.symbolName = symbolName
        self.sortOrder = sortOrder
    }

    var kind: PresetKind {
        get { PresetKind(rawValue: kindRaw) ?? .weightProfile }
        set { kindRaw = newValue.rawValue }
    }

    static func defaultPresets() -> [KeyboardPreset] {
        [
            KeyboardPreset(
                title: "ДЗ",
                kind: .weightProfile,
                weight: 1.0,
                symbolName: "house.fill",
                sortOrder: 0
            ),
            KeyboardPreset(
                title: "Самост.",
                kind: .weightProfile,
                weight: 1.5,
                symbolName: "pencil.and.list.clipboard",
                sortOrder: 1
            ),
            KeyboardPreset(
                title: "Контрольная",
                kind: .weightProfile,
                weight: 2.0,
                symbolName: "doc.text.magnifyingglass",
                sortOrder: 2
            ),
            KeyboardPreset(
                title: "Итоговая",
                kind: .weightProfile,
                weight: 3.0,
                symbolName: "star.circle.fill",
                sortOrder: 3
            ),
            KeyboardPreset(
                title: "5 ×2",
                kind: .quickGrade,
                gradeValue: 5,
                weight: 2.0,
                symbolName: "bolt.fill",
                sortOrder: 4
            ),
            KeyboardPreset(
                title: "4 ×1.5",
                kind: .quickGrade,
                gradeValue: 4,
                weight: 1.5,
                symbolName: "bolt.fill",
                sortOrder: 5
            )
        ]
    }
}

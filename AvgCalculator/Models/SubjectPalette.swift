import SwiftUI

enum GradeTheme {
    static func color(for grade: Int) -> Color {
        switch grade {
        case 5: Color(red: 0.14, green: 0.67, blue: 0.36)
        case 4: Color(red: 0.15, green: 0.48, blue: 0.92)
        case 3: Color(red: 0.92, green: 0.52, blue: 0.10)
        default: Color(red: 0.87, green: 0.22, blue: 0.24)
        }
    }

    static func softBackground(for grade: Int) -> Color {
        color(for: grade).opacity(0.14)
    }

    static func subjectColor(named name: String) -> Color {
        SubjectColorOption(rawValue: name)?.color ?? .blue
    }
}

enum SubjectColorOption: String, CaseIterable, Identifiable {
    case blue
    case indigo
    case purple
    case pink
    case red
    case orange
    case teal
    case green

    var id: String { rawValue }

    var color: Color {
        switch self {
        case .blue: Color(red: 0.16, green: 0.48, blue: 0.96)
        case .indigo: Color(red: 0.35, green: 0.34, blue: 0.84)
        case .purple: Color(red: 0.63, green: 0.32, blue: 0.87)
        case .pink: Color(red: 0.90, green: 0.27, blue: 0.52)
        case .red: Color(red: 0.88, green: 0.24, blue: 0.24)
        case .orange: Color(red: 0.95, green: 0.53, blue: 0.14)
        case .teal: Color(red: 0.10, green: 0.64, blue: 0.72)
        case .green: Color(red: 0.16, green: 0.67, blue: 0.39)
        }
    }
}

struct SubjectTemplate: Identifiable, Hashable {
    var id: String { name }
    let name: String
    let symbolName: String
    let colorName: String

    static let catalog: [SubjectTemplate] = [
        SubjectTemplate(name: "Математика", symbolName: "function", colorName: "blue"),
        SubjectTemplate(name: "Алгебра", symbolName: "x.squareroot", colorName: "indigo"),
        SubjectTemplate(name: "Геометрия", symbolName: "triangle.fill", colorName: "teal"),
        SubjectTemplate(name: "Русский язык", symbolName: "textformat.abc", colorName: "red"),
        SubjectTemplate(name: "Литература", symbolName: "book.fill", colorName: "purple"),
        SubjectTemplate(name: "Английский язык", symbolName: "globe.europe.africa.fill", colorName: "pink"),
        SubjectTemplate(name: "Физика", symbolName: "atom", colorName: "orange"),
        SubjectTemplate(name: "Информатика", symbolName: "chevron.left.forwardslash.chevron.right", colorName: "indigo"),
        SubjectTemplate(name: "Химия", symbolName: "flask.fill", colorName: "green"),
        SubjectTemplate(name: "Биология", symbolName: "leaf.fill", colorName: "green"),
        SubjectTemplate(name: "История", symbolName: "building.columns.fill", colorName: "orange"),
        SubjectTemplate(name: "География", symbolName: "map.fill", colorName: "teal"),
        SubjectTemplate(name: "Обществознание", symbolName: "person.3.fill", colorName: "blue")
    ]

    static let availableSymbols: [String] = [
        "book.closed.fill",
        "function",
        "x.squareroot",
        "triangle.fill",
        "textformat.abc",
        "book.fill",
        "globe.europe.africa.fill",
        "atom",
        "chevron.left.forwardslash.chevron.right",
        "flask.fill",
        "leaf.fill",
        "building.columns.fill",
        "map.fill",
        "person.3.fill",
        "music.note",
        "paintbrush.fill",
        "figure.run",
        "graduationcap.fill"
    ]
}

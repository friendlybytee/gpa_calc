import AppIntents
import Foundation
import SwiftData
import UIKit
import UniformTypeIdentifiers

enum ImportModeAppEnum: String, AppEnum {
    case replaceExisting
    case append

    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Режим импорта")

    static let caseDisplayRepresentations: [ImportModeAppEnum: DisplayRepresentation] = [
        .replaceExisting: DisplayRepresentation(
            title: "Обновить оценки предмета",
            subtitle: "Заменить текущие оценки в совпадающих предметах"
        ),
        .append: DisplayRepresentation(
            title: "Добавить к существующим",
            subtitle: "Дописать распознанные оценки в конец списка"
        )
    ]

    var domainMode: DnevnikImportMode {
        switch self {
        case .replaceExisting: .replaceExisting
        case .append: .append
        }
    }
}

struct ImportDnevnikScreenshotsIntent: AppIntent {
    static let title: LocalizedStringResource = "Импорт оценок из Дневника НСО"

    static let description = IntentDescription(
        "Распознаёт предметы, оценки и коэффициенты со скриншотов экрана «Отметки» в Дневнике НСО и сохраняет их в «Средний балл»."
    )

    static let openAppWhenRun: Bool = false

    @Parameter(
        title: "Скриншоты",
        description: "Один или несколько скриншотов раздела «Отметки» в Дневнике НСО",
        supportedContentTypes: [.image]
    )
    var screenshots: [IntentFile]

    @Parameter(
        title: "Режим импорта",
        default: .replaceExisting
    )
    var mode: ImportModeAppEnum

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let cgImages: [CGImage] = screenshots.compactMap { file in
            UIImage(data: file.data)?.normalizedCGImage()
        }

        guard !cgImages.isEmpty else {
            return .result(dialog: "Не удалось загрузить изображение. Передайте скриншот экрана «Отметки» из Дневника НСО.")
        }

        let parsed = try await DnevnikOCRRecognizer.recognize(images: cgImages)
        let validSubjects = parsed.filter { !$0.grades.isEmpty }

        guard !validSubjects.isEmpty else {
            return .result(dialog: "На скриншоте не найдено оценок из Дневника НСО. Откройте раздел «Отметки» и повторите попытку.")
        }

        let container = try ModelContainer(for: Subject.self, StoredGrade.self, KeyboardPreset.self)
        let summary = try DnevnikImportService.apply(
            parsedSubjects: validSubjects,
            mode: mode.domainMode,
            in: container.mainContext
        )

        let subjectsLabel = GradeFormatters.pluralizedCountLabel(
            count: summary.totalTouchedSubjects,
            one: "предмет",
            few: "предмета",
            many: "предметов"
        )
        let gradesLabel = GradeFormatters.pluralizedCountLabel(
            count: summary.totalGradesImported,
            one: "оценка",
            few: "оценки",
            many: "оценок"
        )

        let previewList = summary.subjectLines.prefix(4).joined(separator: ", ")
        let suffix = summary.subjectLines.count > 4 ? " и ещё \(summary.subjectLines.count - 4)" : ""

        return .result(
            dialog: "Импортировано: \(subjectsLabel), \(gradesLabel) (\(previewList)\(suffix))."
        )
    }
}

struct AvgCalculatorShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: ImportDnevnikScreenshotsIntent(),
            phrases: [
                "Импортировать оценки в \(.applicationName)",
                "Распознать оценки из Дневника в \(.applicationName)"
            ],
            shortTitle: "Импорт из Дневника НСО",
            systemImageName: "doc.text.viewfinder"
        )
    }
}

extension UIImage {
    func normalizedCGImage() -> CGImage? {
        if imageOrientation == .up, let cgImage {
            return cgImage
        }
        let renderer = UIGraphicsImageRenderer(size: size)
        let rendered = renderer.image { _ in
            draw(in: CGRect(origin: .zero, size: size))
        }
        return rendered.cgImage
    }
}

import SwiftUI
import SwiftData
import PhotosUI
import UIKit

struct DnevnikOCRImportView: View {
    let onImported: (DnevnikImportSummary) -> Void

    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Subject.sortOrder) private var existingSubjects: [Subject]

    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var parsedSubjects: [ParsedSubjectGrades] = []
    @State private var importMode: DnevnikImportMode = .replaceExisting
    @State private var isProcessing = false
    @State private var processedImagesCount = 0
    @State private var errorMessage: String? = nil
    @State private var showShortcutsHelp = false

    private var selectedSubjects: [ParsedSubjectGrades] {
        parsedSubjects.filter { $0.isSelected && !$0.grades.isEmpty }
    }

    private var existingSubjectNameSet: Set<String> {
        Set(existingSubjects.map { DnevnikOCRParser.normalizeSubjectName($0.name) })
    }

    var body: some View {
        NavigationStack {
            List {
                sourceSelectionSection

                if isProcessing {
                    Section {
                        HStack(spacing: 12) {
                            ProgressView()
                            Text("Распознаём оценки на устройстве…")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 6)
                    }
                }

                if let errorMessage {
                    Section {
                        Label(errorMessage, systemImage: "exclamationmark.triangle.fill")
                            .font(.subheadline)
                            .foregroundStyle(.orange)
                    }
                }

                if !parsedSubjects.isEmpty {
                    importModeSection
                    recognizedSubjectsSection
                }

                shortcutsAutomationSection
            }
            .navigationTitle("Импорт из Дневника НСО")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Закрыть") { dismiss() }
                }

                if !selectedSubjects.isEmpty {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Импорт (\(selectedSubjects.count))") {
                            applyImport()
                        }
                        .fontWeight(.semibold)
                    }
                }
            }
            .onChange(of: pickerItems) { _, newItems in
                guard !newItems.isEmpty else { return }
                Task {
                    await processPickerItems(newItems)
                }
            }
        }
    }

    // MARK: - Sections

    private var sourceSelectionSection: some View {
        let hasParsedResults = !parsedSubjects.isEmpty
        return Section {
            PhotosPicker(
                selection: $pickerItems,
                maxSelectionCount: 10,
                matching: .images,
                photoLibrary: .shared()
            ) {
                HStack(spacing: 12) {
                    Image(systemName: "photo.stack.fill")
                        .font(.title3)
                        .frame(width: 36, height: 36)
                        .background(
                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                .fill(Color.accentColor.opacity(0.15))
                        )
                        .foregroundStyle(Color.accentColor)

                    VStack(alignment: .leading, spacing: 2) {
                        Text(hasParsedResults ? "Выбрать другие скриншоты" : "Выбрать скриншоты «Отметок»")
                            .font(.body.weight(.semibold))
                            .foregroundStyle(.primary)
                        Text("Можно выбрать сразу 2–3 скрина всей ленты — предметы склеятся автоматически")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(.vertical, 4)
            }

            Button {
                pasteFromClipboard()
            } label: {
                Label("Вставить скриншот из буфера обмена", systemImage: "doc.on.clipboard")
            }
        } footer: {
            if processedImagesCount > 0 {
                Text("Обработано скриншотов: \(processedImagesCount). Распознавание работает полностью локально через Apple Vision.")
            } else {
                Text("Откройте в «Дневнике НСО» раздел «Отметки» и сделайте 1–3 скриншота. Приложение само найдёт предметы, оценки, веса (×1.0, ×1.2, ×2.0…) и сверит их со средним баллом СР.")
            }
        }
    }

    private var importModeSection: some View {
        Section {
            Picker("Режим", selection: $importMode) {
                ForEach(DnevnikImportMode.allCases) { mode in
                    Text(mode.title).tag(mode)
                }
            }
            .pickerStyle(.segmented)
        } header: {
            Text("Если предмет уже есть")
        } footer: {
            Text(importMode.descriptionText)
        }
    }

    private var recognizedSubjectsSection: some View {
        Section {
            ForEach($parsedSubjects) { $subject in
                recognizedSubjectRow(subject: $subject)
            }
        } header: {
            HStack {
                Text("Распознанные предметы")
                Spacer()
                Text("\(selectedSubjects.count) из \(parsedSubjects.count)")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
    }

    private func recognizedSubjectRow(subject: Binding<ParsedSubjectGrades>) -> some View {
        let item = subject.wrappedValue
        let isExisting = existingSubjectNameSet.contains(DnevnikOCRParser.normalizeSubjectName(item.subjectName))

        return VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                Button {
                    subject.isSelected.wrappedValue.toggle()
                } label: {
                    Image(systemName: item.isSelected ? "checkmark.circle.fill" : "circle")
                        .font(.title3)
                        .foregroundStyle(item.isSelected ? Color.accentColor : Color.secondary)
                }
                .buttonStyle(.plain)
                .disabled(item.grades.isEmpty)

                VStack(alignment: .leading, spacing: 3) {
                    HStack(spacing: 6) {
                        Text(item.subjectName)
                            .font(.headline)
                            .lineLimit(2)

                        Text(isExisting ? "Обновится" : "Новый")
                            .font(.caption2.weight(.semibold))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(
                                Capsule()
                                    .fill(isExisting ? Color.blue.opacity(0.14) : Color.green.opacity(0.14))
                            )
                            .foregroundStyle(isExisting ? Color.blue : Color.green)
                    }

                    verificationBadge(for: item)
                }

                Spacer()

                if let computed = item.computedAverage {
                    Text(GradeFormatters.formatAverage(computed))
                        .font(.headline.weight(.bold))
                        .monospacedDigit()
                        .foregroundStyle(
                            GradeTheme.color(for: GradeEngine.roundedGrade(for: computed, threshold: GradeEngine.defaultThreshold))
                        )
                }
            }

            if !item.grades.isEmpty {
                FlowLayout(spacing: 6, lineSpacing: 6) {
                    ForEach(item.grades) { cell in
                        let color = GradeTheme.color(for: cell.value)
                        HStack(spacing: 4) {
                            Text("\(cell.value)")
                                .font(.subheadline.weight(.bold))
                                .monospacedDigit()
                                .foregroundStyle(color)

                            if abs(cell.weight - 1.0) > 1e-4 {
                                Text("×\(GradeFormatters.formatWeight(cell.weight))")
                                    .font(.caption2.weight(.bold))
                                    .monospacedDigit()
                                    .foregroundStyle(color.opacity(0.85))
                            }

                            Button {
                                subject.grades.wrappedValue.removeAll { $0.id == cell.id }
                                if subject.grades.wrappedValue.isEmpty {
                                    subject.isSelected.wrappedValue = false
                                }
                            } label: {
                                Image(systemName: "xmark")
                                    .font(.system(size: 8, weight: .bold))
                                    .foregroundStyle(.secondary)
                            }
                            .buttonStyle(.plain)
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 5)
                        .background(
                            RoundedRectangle(cornerRadius: 8, style: .continuous)
                                .fill(color.opacity(0.12))
                        )
                    }
                }
            } else {
                Text("Оценки обрезаны по краю экрана — добавьте следующий скриншот прокрутки")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 4)
        .opacity(item.isSelected || item.grades.isEmpty ? 1.0 : 0.55)
    }

    @ViewBuilder
    private func verificationBadge(for subject: ParsedSubjectGrades) -> some View {
        switch subject.verificationStatus {
        case .verified:
            if let reported = subject.reportedAverage {
                Label("Совпало с СР: \(GradeFormatters.formatAverage(reported))", systemImage: "checkmark.seal.fill")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.green)
            }
        case let .mismatch(reported, computed):
            Label(
                "СР в дневнике \(GradeFormatters.formatAverage(reported)), распознано \(GradeFormatters.formatAverage(computed))",
                systemImage: "exclamationmark.triangle.fill"
            )
            .font(.caption.weight(.medium))
            .foregroundStyle(.orange)
        case .clipped:
            Label("Обрезан по краю скриншота", systemImage: "crop")
                .font(.caption.weight(.medium))
                .foregroundStyle(.orange)
        case .noReportedAverage:
            Text(
                GradeFormatters.pluralizedCountLabel(
                    count: subject.grades.count,
                    one: "оценка",
                    few: "оценки",
                    many: "оценок"
                )
            )
            .font(.caption)
            .foregroundStyle(.secondary)
        }
    }

    private var shortcutsAutomationSection: some View {
        Section {
            DisclosureGroup(
                isExpanded: $showShortcutsHelp,
                content: {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Можно настроить импорт в одно нажатие прямо поверх «Дневника НСО» через приложение «Команды» (Shortcuts):")
                            .font(.caption)
                            .foregroundStyle(.secondary)

                        VStack(alignment: .leading, spacing: 5) {
                            Text("1. Откройте приложение «Команды» → «+»")
                            Text("2. Добавьте действие «Сделать снимок экрана»")
                            Text("3. Добавьте «Импорт оценок из Дневника НСО» (Средний балл) и передайте снимок экрана")
                            Text("4. Повесьте команду на кнопку действия (Action Button) или «Касание задней панели» в Настройках → Универсальный доступ")
                        }
                        .font(.caption.weight(.medium))
                    }
                    .padding(.vertical, 4)
                },
                label: {
                    Label("Быстрый запуск через «Команды» iOS", systemImage: "bolt.badge.automatic")
                        .font(.subheadline.weight(.medium))
                }
            )
        }
    }

    // MARK: - Actions

    private func processPickerItems(_ items: [PhotosPickerItem]) async {
        isProcessing = true
        errorMessage = nil

        var images: [CGImage] = []
        for item in items {
            if let data = try? await item.loadTransferable(type: Data.self),
               let uiImage = UIImage(data: data),
               let cgImage = uiImage.normalizedCGImage() {
                images.append(cgImage)
            }
        }

        await recognize(images: images)
    }

    private func pasteFromClipboard() {
        guard let image = UIPasteboard.general.image,
              let cgImage = image.normalizedCGImage() else {
            errorMessage = "В буфере обмена нет изображения. Сначала скопируйте скриншот экрана «Отметки»."
            return
        }

        Task {
            isProcessing = true
            errorMessage = nil
            await recognize(images: [cgImage])
        }
    }

    private func recognize(images: [CGImage]) async {
        guard !images.isEmpty else {
            isProcessing = false
            errorMessage = "Не удалось прочитать выбранные изображения."
            return
        }

        do {
            let results = try await DnevnikOCRRecognizer.recognize(images: images)
            processedImagesCount = images.count
            parsedSubjects = results
            if results.isEmpty {
                errorMessage = "Предметы и оценки не найдены. Убедитесь, что это скриншот раздела «Отметки» из приложения «Дневник НСО»."
            }
        } catch {
            errorMessage = "Ошибка распознавания: \(error.localizedDescription)"
        }
        isProcessing = false
    }

    private func applyImport() {
        do {
            let summary = try DnevnikImportService.apply(
                parsedSubjects: parsedSubjects,
                mode: importMode,
                in: modelContext
            )
            onImported(summary)
            dismiss()
        } catch {
            errorMessage = "Не удалось сохранить оценки: \(error.localizedDescription)"
        }
    }
}

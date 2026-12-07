import SwiftUI
import SwiftData

// MARK: - Subject Editor Sheet

struct SubjectEditorSheet: View {
    let subject: Subject?
    let nextSortOrder: Int
    var initialGrades: [GradeItem] = []
    var onCreated: ((String) -> Void)? = nil

    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss

    @State private var name: String
    @State private var symbolName: String
    @State private var colorName: String
    @FocusState private var isNameFocused: Bool

    init(
        subject: Subject?,
        nextSortOrder: Int,
        initialGrades: [GradeItem] = [],
        onCreated: ((String) -> Void)? = nil
    ) {
        self.subject = subject
        self.nextSortOrder = nextSortOrder
        self.initialGrades = initialGrades
        self.onCreated = onCreated
        _name = State(initialValue: subject?.name ?? "")
        _symbolName = State(initialValue: subject?.symbolName ?? "book.closed.fill")
        _colorName = State(initialValue: subject?.colorName ?? "blue")
    }

    private var trimmedName: String {
        name.trimmingCharacters(in: .whitespacesAndNewlines)
    }

    var body: some View {
        NavigationStack {
            Form {
                if subject == nil {
                    Section("Быстрый выбор предмета") {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 8) {
                                ForEach(SubjectTemplate.catalog) { template in
                                    let isSelected = name == template.name
                                    let color = GradeTheme.subjectColor(named: template.colorName)
                                    Button {
                                        name = template.name
                                        symbolName = template.symbolName
                                        colorName = template.colorName
                                    } label: {
                                        HStack(spacing: 6) {
                                            Image(systemName: template.symbolName)
                                                .font(.caption.weight(.semibold))
                                            Text(template.name)
                                                .font(.caption.weight(.semibold))
                                        }
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 7)
                                        .background(
                                            Capsule()
                                                .fill(isSelected ? color : color.opacity(0.14))
                                        )
                                        .foregroundStyle(isSelected ? Color.white : color)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                            .padding(.vertical, 4)
                        }
                    }
                }

                Section("Название") {
                    TextField("Например, Математика", text: $name)
                        .focused($isNameFocused)
                }

                Section("Цвет") {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 38), spacing: 10)], spacing: 10) {
                        ForEach(SubjectColorOption.allCases) { option in
                            let isSelected = colorName == option.rawValue
                            Button {
                                colorName = option.rawValue
                            } label: {
                                Circle()
                                    .fill(option.color)
                                    .frame(width: 34, height: 34)
                                    .overlay {
                                        if isSelected {
                                            Image(systemName: "checkmark")
                                                .font(.caption.weight(.bold))
                                                .foregroundStyle(.white)
                                        }
                                    }
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.vertical, 4)
                }

                Section("Иконка") {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 42), spacing: 10)], spacing: 10) {
                        ForEach(SubjectTemplate.availableSymbols, id: \.self) { symbol in
                            let isSelected = symbolName == symbol
                            let activeColor = GradeTheme.subjectColor(named: colorName)
                            Button {
                                symbolName = symbol
                            } label: {
                                Image(systemName: symbol)
                                    .font(.body.weight(.semibold))
                                    .frame(width: 40, height: 40)
                                    .background(
                                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                                            .fill(isSelected ? activeColor : Color(.tertiarySystemFill))
                                    )
                                    .foregroundStyle(isSelected ? Color.white : Color.primary)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.vertical, 4)
                }
            }
            .navigationTitle(subject == nil ? "Новый предмет" : "Изменить предмет")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Отмена") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Сохранить") {
                        save()
                        dismiss()
                    }
                    .disabled(trimmedName.isEmpty)
                }
            }
            .onAppear {
                if subject == nil {
                    isNameFocused = true
                }
            }
        }
    }

    private func save() {
        if let existing = subject {
            existing.name = trimmedName
            existing.symbolName = symbolName
            existing.colorName = colorName
        } else {
            let newSubject = Subject(
                name: trimmedName,
                symbolName: symbolName,
                colorName: colorName,
                sortOrder: nextSortOrder
            )
            modelContext.insert(newSubject)
            for (idx, item) in initialGrades.enumerated() {
                let stored = StoredGrade(
                    value: item.value,
                    weight: item.weight,
                    label: item.label,
                    orderIndex: idx,
                    createdAt: item.createdAt,
                    subject: newSubject
                )
                modelContext.insert(stored)
            }
        }
        try? modelContext.save()
        if subject == nil {
            onCreated?(trimmedName)
        }
    }
}

// MARK: - Save Quick Grades to Subject Sheet

struct SaveToSubjectSheet: View {
    let gradesToSave: [GradeItem]
    let onSaved: (String) -> Void

    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \Subject.sortOrder) private var subjects: [Subject]

    enum SaveMode: String, CaseIterable, Identifiable {
        case append
        case replace

        var id: String { rawValue }
        var title: String {
            switch self {
            case .append: "Добавить к оценкам"
            case .replace: "Заменить оценки"
            }
        }
    }

    @State private var saveMode: SaveMode = .append
    @State private var showCreateSubject = false

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button {
                        showCreateSubject = true
                    } label: {
                        Label("Создать новый предмет с этими оценками", systemImage: "plus.circle.fill")
                            .font(.body.weight(.medium))
                    }
                }

                if !subjects.isEmpty {
                    Section("Режим сохранения в существующий") {
                        Picker("Режим", selection: $saveMode) {
                            ForEach(SaveMode.allCases) { mode in
                                Text(mode.title).tag(mode)
                            }
                        }
                        .pickerStyle(.segmented)
                    }

                    Section("Выберите предмет") {
                        ForEach(subjects) { subject in
                            Button {
                                save(to: subject)
                            } label: {
                                HStack(spacing: 12) {
                                    Image(systemName: subject.symbolName)
                                        .font(.subheadline.weight(.semibold))
                                        .frame(width: 34, height: 34)
                                        .background(
                                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                                .fill(GradeTheme.subjectColor(named: subject.colorName).opacity(0.16))
                                        )
                                        .foregroundStyle(GradeTheme.subjectColor(named: subject.colorName))

                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(subject.name)
                                            .font(.body.weight(.medium))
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

                                    Spacer()

                                    Image(systemName: "arrow.down.doc")
                                        .foregroundStyle(Color.accentColor)
                                }
                            }
                            .tint(.primary)
                        }
                    }
                }
            }
            .navigationTitle("Сохранить в предмет")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Отмена") { dismiss() }
                }
            }
            .sheet(isPresented: $showCreateSubject) {
                SubjectEditorSheet(
                    subject: nil,
                    nextSortOrder: (subjects.map(\.sortOrder).max() ?? -1) + 1,
                    initialGrades: gradesToSave,
                    onCreated: { createdName in
                        onSaved(createdName)
                        dismiss()
                    }
                )
            }
        }
    }

    private func save(to subject: Subject) {
        if saveMode == .replace {
            for existing in subject.grades {
                modelContext.delete(existing)
            }
            subject.grades.removeAll()
        }

        var nextIdx = subject.nextOrderIndex()
        for item in gradesToSave {
            let stored = StoredGrade(
                value: item.value,
                weight: item.weight,
                label: item.label,
                orderIndex: nextIdx,
                createdAt: item.createdAt,
                subject: subject
            )
            modelContext.insert(stored)
            nextIdx += 1
        }
        try? modelContext.save()
        onSaved(subject.name)
        dismiss()
    }
}

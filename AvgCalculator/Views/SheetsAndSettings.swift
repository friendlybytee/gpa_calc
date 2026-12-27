import SwiftUI
import SwiftData

// MARK: - Threshold Editor Sheet

struct ThresholdEditorSheet: View {
    @Environment(SettingsStore.self) private var settings
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        @Bindable var bindableSettings = settings

        NavigationStack {
            Form {
                Section {
                    VStack(spacing: 16) {
                        HStack {
                            Text("Порог округления")
                                .font(.headline)
                            Spacer()
                            Text(GradeFormatters.formatThreshold(settings.roundingThreshold))
                                .font(.system(size: 32, weight: .bold, design: .rounded))
                                .monospacedDigit()
                                .foregroundStyle(Color.accentColor)
                        }

                        Slider(
                            value: $bindableSettings.roundingThreshold,
                            in: GradeEngine.minThreshold...GradeEngine.maxThreshold,
                            step: 0.01
                        )

                        Stepper(
                            "Точная настройка (±0.01)",
                            value: $bindableSettings.roundingThreshold,
                            in: GradeEngine.minThreshold...GradeEngine.maxThreshold,
                            step: 0.01
                        )
                        .font(.subheadline)
                    }
                    .padding(.vertical, 6)
                }

                Section("Быстрый выбор") {
                    LazyVGrid(columns: [GridItem(.adaptive(minimum: 72), spacing: 8)], spacing: 8) {
                        ForEach(GradeEngine.commonThresholds, id: \.self) { value in
                            let isSelected = abs(settings.roundingThreshold - value) < 1e-4
                            Button {
                                settings.roundingThreshold = value
                            } label: {
                                Text(GradeFormatters.formatThreshold(value))
                                    .font(.subheadline.weight(.semibold))
                                    .monospacedDigit()
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 9)
                                    .background(
                                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                                            .fill(isSelected ? Color.accentColor : Color(.tertiarySystemFill))
                                    )
                                    .foregroundStyle(isSelected ? Color.white : Color.primary)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.vertical, 4)
                }

                Section("Границы итоговых оценок") {
                    ForEach([5, 4, 3], id: \.self) { grade in
                        let boundary = GradeEngine.requiredAverage(for: grade, threshold: settings.roundingThreshold)
                        HStack {
                            Text("\(grade)")
                                .font(.headline.weight(.bold))
                                .frame(width: 28, height: 28)
                                .background(
                                    RoundedRectangle(cornerRadius: 8, style: .continuous)
                                        .fill(GradeTheme.color(for: grade))
                                )
                                .foregroundStyle(.white)
                            Text("Оценка «\(grade)»")
                                .font(.subheadline.weight(.medium))
                            Spacer()
                            Text("от \(GradeFormatters.formatAverage(boundary))")
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                        }
                    }

                    HStack {
                        Text("2")
                            .font(.headline.weight(.bold))
                            .frame(width: 28, height: 28)
                            .background(
                                RoundedRectangle(cornerRadius: 8, style: .continuous)
                                    .fill(GradeTheme.color(for: 2))
                            )
                            .foregroundStyle(.white)
                        Text("Оценка «2»")
                            .font(.subheadline.weight(.medium))
                        Spacer()
                        let boundary3 = GradeEngine.requiredAverage(for: 3, threshold: settings.roundingThreshold)
                        Text("ниже \(GradeFormatters.formatAverage(boundary3))")
                            .font(.subheadline.weight(.semibold))
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .navigationTitle("Порог оценки")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Готово") {
                        dismiss()
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

// MARK: - Custom Weight Sheet

struct CustomWeightSheet: View {
    let onConfirm: (Double, Bool) -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var inputText: String = ""
    @State private var saveToQuickList: Bool = true
    @FocusState private var isFocused: Bool

    private var parsedWeight: Double? {
        GradeFormatters.parseWeight(inputText)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack {
                        Text("×")
                            .font(.title2.weight(.bold))
                            .foregroundStyle(.secondary)
                        TextField("Например, 1.25 или 2.5", text: $inputText)
                            .keyboardType(.decimalPad)
                            .font(.title3.weight(.semibold))
                            .monospacedDigit()
                            .focused($isFocused)
                    }

                    Toggle("Сохранить в списке коэффициентов", isOn: $saveToQuickList)
                } footer: {
                    Text("Допустимые значения от 0.1 до 20. Можно вводить точку или запятую.")
                }
            }
            .navigationTitle("Свой коэффициент")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Отмена") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Применить") {
                        guard let weight = parsedWeight else { return }
                        onConfirm(weight, saveToQuickList)
                        dismiss()
                    }
                    .disabled(parsedWeight == nil)
                }
            }
            .onAppear {
                isFocused = true
            }
        }
        .presentationDetents([.height(260), .medium])
    }
}

// MARK: - Grade Edit Sheet

struct GradeEditSheet: View {
    let item: GradeItem
    let availableWeights: [Double]
    let onSave: (GradeItem) -> Void
    let onDelete: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var gradeValue: Int
    @State private var weight: Double
    @State private var customWeightText: String
    @State private var label: String

    init(
        item: GradeItem,
        availableWeights: [Double],
        onSave: @escaping (GradeItem) -> Void,
        onDelete: @escaping () -> Void
    ) {
        self.item = item
        self.availableWeights = availableWeights
        self.onSave = onSave
        self.onDelete = onDelete
        _gradeValue = State(initialValue: item.value)
        _weight = State(initialValue: item.weight)
        _customWeightText = State(initialValue: GradeFormatters.formatWeight(item.weight))
        _label = State(initialValue: item.label ?? "")
    }

    private var effectiveWeight: Double? {
        GradeFormatters.parseWeight(customWeightText)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Оценка") {
                    HStack(spacing: 10) {
                        ForEach([2, 3, 4, 5], id: \.self) { candidate in
                            let isSelected = gradeValue == candidate
                            let color = GradeTheme.color(for: candidate)
                            Button {
                                gradeValue = candidate
                            } label: {
                                Text("\(candidate)")
                                    .font(.title2.weight(.bold))
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 12)
                                    .background(
                                        RoundedRectangle(cornerRadius: 12, style: .continuous)
                                            .fill(isSelected ? color : color.opacity(0.14))
                                    )
                                    .foregroundStyle(isSelected ? Color.white : color)
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.vertical, 4)
                }

                Section("Коэффициент") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(availableWeights, id: \.self) { w in
                                let isSelected = abs(weight - w) < 1e-4
                                Button {
                                    weight = w
                                    customWeightText = GradeFormatters.formatWeight(w)
                                } label: {
                                    Text("×\(GradeFormatters.formatWeight(w))")
                                        .font(.subheadline.weight(.semibold))
                                        .monospacedDigit()
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 7)
                                        .background(
                                            Capsule()
                                                .fill(isSelected ? Color.accentColor : Color(.tertiarySystemFill))
                                        )
                                        .foregroundStyle(isSelected ? Color.white : Color.primary)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.vertical, 2)
                    }

                    HStack {
                        Text("Точный вес")
                        Spacer()
                        TextField("1", text: $customWeightText)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                            .monospacedDigit()
                            .frame(width: 90)
                            .onChange(of: customWeightText) { _, newValue in
                                if let parsed = GradeFormatters.parseWeight(newValue) {
                                    weight = parsed
                                }
                            }
                    }
                }

                Section("Подпись (необязательно)") {
                    TextField("Например, Контрольная", text: $label)
                }

                Section {
                    Button(role: .destructive) {
                        onDelete()
                        dismiss()
                    } label: {
                        HStack {
                            Spacer()
                            Label("Удалить оценку", systemImage: "trash")
                            Spacer()
                        }
                    }
                }
            }
            .navigationTitle("Изменить оценку")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Отмена") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Сохранить") {
                        guard let finalWeight = effectiveWeight else { return }
                        let trimmedLabel = label.trimmingCharacters(in: .whitespacesAndNewlines)
                        let updated = GradeItem(
                            id: item.id,
                            value: gradeValue,
                            weight: finalWeight,
                            label: trimmedLabel.isEmpty ? nil : trimmedLabel,
                            createdAt: item.createdAt
                        )
                        onSave(updated)
                        dismiss()
                    }
                    .disabled(effectiveWeight == nil)
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}

// MARK: - Preset Manager & Editor

struct PresetManagerView: View {
    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Query(sort: \KeyboardPreset.sortOrder) private var presets: [KeyboardPreset]

    @State private var showAddSheet = false
    @State private var editingPreset: KeyboardPreset? = nil
    @State private var showResetConfirmation = false

    var body: some View {
        NavigationStack {
            List {
                if presets.isEmpty {
                    ContentUnavailableView(
                        "Нет пресетов",
                        systemImage: "slider.horizontal.3",
                        description: Text("Добавьте быстрые кнопки для типов работ или частых оценок с весом.")
                    )
                } else {
                    Section {
                        ForEach(presets) { preset in
                            Button {
                                editingPreset = preset
                            } label: {
                                presetRow(preset)
                            }
                            .tint(.primary)
                        }
                        .onDelete(perform: deletePresets)
                        .onMove(perform: movePresets)
                    } footer: {
                        Text("Пресеты отображаются прямо над клавиатурой оценок 2–5. Нажмите на пресет, чтобы отредактировать, или перетащите для изменения порядка.")
                    }
                }

                Section {
                    Button("Восстановить пресеты по умолчанию") {
                        showResetConfirmation = true
                    }
                }
            }
            .navigationTitle("Пресеты клавиатуры")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Готово") { dismiss() }
                }
                ToolbarItemGroup(placement: .primaryAction) {
                    if !presets.isEmpty {
                        EditButton()
                    }
                    Button {
                        showAddSheet = true
                    } label: {
                        Image(systemName: "plus")
                    }
                    .accessibilityLabel("Добавить пресет")
                }
            }
            .sheet(isPresented: $showAddSheet) {
                PresetEditorSheet(preset: nil, nextSortOrder: (presets.map(\.sortOrder).max() ?? -1) + 1)
            }
            .sheet(item: $editingPreset) { preset in
                PresetEditorSheet(preset: preset, nextSortOrder: preset.sortOrder)
            }
            .confirmationDialog(
                "Заменить текущие пресеты на стандартные?",
                isPresented: $showResetConfirmation,
                titleVisibility: .visible
            ) {
                Button("Восстановить", role: .destructive) {
                    resetToDefaults()
                }
                Button("Отмена", role: .cancel) {}
            }
        }
    }

    private func presetRow(_ preset: KeyboardPreset) -> some View {
        HStack(spacing: 12) {
            if preset.kind == .quickGrade, let grade = preset.gradeValue {
                Text("\(grade)")
                    .font(.headline.weight(.bold))
                    .frame(width: 34, height: 34)
                    .background(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .fill(GradeTheme.color(for: grade))
                    )
                    .foregroundStyle(.white)
            } else {
                Image(systemName: preset.symbolName)
                    .font(.subheadline.weight(.semibold))
                    .frame(width: 34, height: 34)
                    .background(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .fill(Color.accentColor.opacity(0.14))
                    )
                    .foregroundStyle(Color.accentColor)
            }

            VStack(alignment: .leading, spacing: 2) {
                Text(preset.title)
                    .font(.body.weight(.medium))
                Text(preset.kind.title)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            Spacer()

            Text("×\(GradeFormatters.formatWeight(preset.weight))")
                .font(.subheadline.weight(.bold))
                .monospacedDigit()
                .padding(.horizontal, 9)
                .padding(.vertical, 4)
                .background(
                    Capsule()
                        .fill(Color(.tertiarySystemFill))
                )
                .foregroundStyle(.secondary)
        }
    }

    private func deletePresets(at offsets: IndexSet) {
        for index in offsets {
            modelContext.delete(presets[index])
        }
        try? modelContext.save()
    }

    private func movePresets(from source: IndexSet, to destination: Int) {
        var reordered = presets
        reordered.move(fromOffsets: source, toOffset: destination)
        for (idx, preset) in reordered.enumerated() {
            preset.sortOrder = idx
        }
        try? modelContext.save()
    }

    private func resetToDefaults() {
        for preset in presets {
            modelContext.delete(preset)
        }
        for defaultPreset in KeyboardPreset.defaultPresets() {
            modelContext.insert(defaultPreset)
        }
        try? modelContext.save()
    }
}

struct PresetEditorSheet: View {
    let preset: KeyboardPreset?
    let nextSortOrder: Int

    @Environment(\.modelContext) private var modelContext
    @Environment(SettingsStore.self) private var settings
    @Environment(\.dismiss) private var dismiss

    @State private var kind: PresetKind
    @State private var title: String
    @State private var gradeValue: Int
    @State private var weightText: String
    @State private var symbolName: String

    private static let presetSymbols = [
        "house.fill",
        "pencil.and.list.clipboard",
        "doc.text.magnifyingglass",
        "star.circle.fill",
        "bolt.fill",
        "checkmark.circle.fill",
        "flame.fill",
        "book.fill",
        "testtube.2",
        "graduationcap.fill"
    ]

    init(preset: KeyboardPreset?, nextSortOrder: Int) {
        self.preset = preset
        self.nextSortOrder = nextSortOrder
        _kind = State(initialValue: preset?.kind ?? .weightProfile)
        _title = State(initialValue: preset?.title ?? "")
        _gradeValue = State(initialValue: preset?.gradeValue ?? 5)
        _weightText = State(initialValue: GradeFormatters.formatWeight(preset?.weight ?? 2.0))
        _symbolName = State(initialValue: preset?.symbolName ?? "doc.text.magnifyingglass")
    }

    private var parsedWeight: Double? {
        GradeFormatters.parseWeight(weightText)
    }

    private var effectiveTitle: String {
        let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty { return trimmed }
        if kind == .quickGrade, let w = parsedWeight {
            return "\(gradeValue) ×\(GradeFormatters.formatWeight(w))"
        }
        return ""
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Тип пресета", selection: $kind) {
                        ForEach(PresetKind.allCases) { option in
                            Text(option.title).tag(option)
                        }
                    }
                    .pickerStyle(.segmented)
                } footer: {
                    Text(kind.descriptionText)
                }

                Section("Название") {
                    TextField(
                        kind == .quickGrade ? "Например, КР на 5 (или авто)" : "Например, Контрольная",
                        text: $title
                    )
                }

                if kind == .quickGrade {
                    Section("Оценка") {
                        HStack(spacing: 10) {
                            ForEach([2, 3, 4, 5], id: \.self) { g in
                                let isSelected = gradeValue == g
                                let color = GradeTheme.color(for: g)
                                Button {
                                    gradeValue = g
                                } label: {
                                    Text("\(g)")
                                        .font(.title3.weight(.bold))
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 10)
                                        .background(
                                            RoundedRectangle(cornerRadius: 10, style: .continuous)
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

                Section("Коэффициент") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(settings.allAvailableWeights, id: \.self) { w in
                                let isSelected = parsedWeight.map { abs($0 - w) < 1e-4 } ?? false
                                Button {
                                    weightText = GradeFormatters.formatWeight(w)
                                } label: {
                                    Text("×\(GradeFormatters.formatWeight(w))")
                                        .font(.subheadline.weight(.semibold))
                                        .monospacedDigit()
                                        .padding(.horizontal, 12)
                                        .padding(.vertical, 7)
                                        .background(
                                            Capsule()
                                                .fill(isSelected ? Color.accentColor : Color(.tertiarySystemFill))
                                        )
                                        .foregroundStyle(isSelected ? Color.white : Color.primary)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.vertical, 2)
                    }

                    HStack {
                        Text("Своё значение")
                        Spacer()
                        TextField("2", text: $weightText)
                            .keyboardType(.decimalPad)
                            .multilineTextAlignment(.trailing)
                            .monospacedDigit()
                            .frame(width: 90)
                    }
                }

                if kind == .weightProfile {
                    Section("Иконка") {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 44), spacing: 10)], spacing: 10) {
                            ForEach(Self.presetSymbols, id: \.self) { symbol in
                                let isSelected = symbolName == symbol
                                Button {
                                    symbolName = symbol
                                } label: {
                                    Image(systemName: symbol)
                                        .font(.body.weight(.semibold))
                                        .frame(width: 42, height: 42)
                                        .background(
                                            RoundedRectangle(cornerRadius: 10, style: .continuous)
                                                .fill(isSelected ? Color.accentColor : Color(.tertiarySystemFill))
                                        )
                                        .foregroundStyle(isSelected ? Color.white : Color.primary)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            .navigationTitle(preset == nil ? "Новый пресет" : "Редактировать")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Отмена") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Сохранить") {
                        savePreset()
                        dismiss()
                    }
                    .disabled(parsedWeight == nil || effectiveTitle.isEmpty)
                }
            }
        }
    }

    private func savePreset() {
        guard let weight = parsedWeight else { return }
        if let existing = preset {
            existing.title = effectiveTitle
            existing.kind = kind
            existing.gradeValue = kind == .quickGrade ? gradeValue : nil
            existing.weight = weight
            existing.symbolName = kind == .quickGrade ? "bolt.fill" : symbolName
        } else {
            let newPreset = KeyboardPreset(
                title: effectiveTitle,
                kind: kind,
                gradeValue: kind == .quickGrade ? gradeValue : nil,
                weight: weight,
                symbolName: kind == .quickGrade ? "bolt.fill" : symbolName,
                sortOrder: nextSortOrder
            )
            modelContext.insert(newPreset)
        }
        try? modelContext.save()
    }
}

// MARK: - Settings Sheet

struct SettingsView: View {
    @Environment(SettingsStore.self) private var settings
    @Environment(\.dismiss) private var dismiss

    @State private var showThresholdSheet = false
    @State private var showPresetManager = false
    @State private var showAddWeightSheet = false
    @State private var showOCRImport = false

    var body: some View {
        NavigationStack {
            List {
                Section("Расчёт и округление") {
                    Button {
                        showThresholdSheet = true
                    } label: {
                        HStack {
                            Label("Порог оценки", systemImage: "dial.medium")
                            Spacer()
                            Text(GradeFormatters.formatThreshold(settings.roundingThreshold))
                                .monospacedDigit()
                                .foregroundStyle(.secondary)
                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.tertiary)
                        }
                    }
                    .tint(.primary)
                }

                Section {
                    HStack {
                        Text("Стандартные")
                            .foregroundStyle(.secondary)
                        Spacer()
                        Text(GradeEngine.standardWeights.map { "×\(GradeFormatters.formatWeight($0))" }.joined(separator: ", "))
                            .font(.subheadline)
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }

                    ForEach(settings.customWeights, id: \.self) { weight in
                        HStack {
                            Text("Свой коэффициент")
                            Spacer()
                            Text("×\(GradeFormatters.formatWeight(weight))")
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                                .foregroundStyle(Color.accentColor)
                        }
                        .swipeActions(edge: .trailing) {
                            Button(role: .destructive) {
                                settings.removeCustomWeight(weight)
                            } label: {
                                Label("Удалить", systemImage: "trash")
                            }
                        }
                    }

                    Button {
                        showAddWeightSheet = true
                    } label: {
                        Label("Добавить свой коэффициент", systemImage: "plus.circle")
                    }
                } header: {
                    Text("Коэффициенты оценок")
                } footer: {
                    Text("Добавленные коэффициенты появляются в панели выбора веса на клавиатуре.")
                }

                Section("Клавиатура") {
                    Button {
                        showPresetManager = true
                    } label: {
                        HStack {
                            Label("Пресеты клавиатуры", systemImage: "slider.horizontal.3")
                            Spacer()
                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.tertiary)
                        }
                    }
                    .tint(.primary)
                }

                Section("Импорт оценок") {
                    Button {
                        showOCRImport = true
                    } label: {
                        HStack {
                            Label("Импорт из Дневника НСО (OCR)", systemImage: "doc.text.viewfinder")
                            Spacer()
                            Image(systemName: "chevron.right")
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(.tertiary)
                        }
                    }
                    .tint(.primary)
                }

                Section("Формула") {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Средневзвешенный балл = Σ(оценка × вес) / Σ(вес)")
                            .font(.subheadline.weight(.medium))
                        Text("Если дробная часть среднего балла больше или равна порогу (\(GradeFormatters.formatThreshold(settings.roundingThreshold))), итоговая оценка округляется вверх.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 4)
                }
            }
            .navigationTitle("Настройки")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Готово") { dismiss() }
                }
            }
            .sheet(isPresented: $showThresholdSheet) {
                ThresholdEditorSheet()
            }
            .sheet(isPresented: $showPresetManager) {
                PresetManagerView()
            }
            .sheet(isPresented: $showAddWeightSheet) {
                CustomWeightSheet { newWeight, _ in
                    _ = settings.addCustomWeight(newWeight)
                }
            }
            .sheet(isPresented: $showOCRImport) {
                DnevnikOCRImportView { _ in }
            }
        }
    }
}

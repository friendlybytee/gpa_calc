import SwiftUI
import SwiftData

struct GradeCalculatorView: View {
    let grades: [GradeItem]
    let onAddGrade: (Int, Double, String?) -> Void
    let onUpdateGrade: (GradeItem) -> Void
    let onDeleteGrade: (UUID) -> Void
    let onDeleteLast: () -> Void
    let onClearAll: () -> Void

    @Environment(SettingsStore.self) private var settings
    @Query(sort: \KeyboardPreset.sortOrder) private var presets: [KeyboardPreset]

    @State private var activeWeight: Double = 1.0
    @State private var activeLabel: String? = nil
    @State private var selectedTargetGrade: Int? = nil

    @State private var showThresholdSheet = false
    @State private var showCustomWeightSheet = false
    @State private var showPresetManager = false
    @State private var showClearConfirmation = false
    @State private var editingGrade: GradeItem? = nil

    private var summary: GradeSummary? {
        GradeEngine.summarize(grades, threshold: settings.roundingThreshold)
    }

    private var availableTargets: [Int] {
        GradeEngine.availableTargetGrades(for: summary)
    }

    private var effectiveTargetGrade: Int? {
        guard !availableTargets.isEmpty else { return nil }
        if let selected = selectedTargetGrade, availableTargets.contains(selected) {
            return selected
        }
        return availableTargets.first
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                resultCard
                if summary != nil {
                    targetHintCard
                }
                gradesListCard
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 16)
        }
        .background(Color(.systemGroupedBackground))
        .safeAreaInset(edge: .bottom, spacing: 0) {
            GradeKeyboardView(
                availableWeights: settings.allAvailableWeights,
                presets: presets,
                activeWeight: $activeWeight,
                activeLabel: $activeLabel,
                canDelete: !grades.isEmpty,
                onAddGrade: onAddGrade,
                onBackspace: onDeleteLast,
                onClearAll: {
                    if grades.count >= 4 {
                        showClearConfirmation = true
                    } else {
                        onClearAll()
                    }
                },
                onOpenCustomWeight: { showCustomWeightSheet = true },
                onOpenPresetManager: { showPresetManager = true }
            )
        }
        .sheet(isPresented: $showThresholdSheet) {
            ThresholdEditorSheet()
        }
        .sheet(isPresented: $showCustomWeightSheet) {
            CustomWeightSheet { newWeight, shouldSave in
                if shouldSave {
                    activeWeight = settings.addCustomWeight(newWeight)
                } else {
                    activeWeight = GradeEngine.normalizedWeight(newWeight)
                }
                activeLabel = nil
            }
        }
        .sheet(isPresented: $showPresetManager) {
            PresetManagerView()
        }
        .sheet(item: $editingGrade) { item in
            GradeEditSheet(
                item: item,
                availableWeights: settings.allAvailableWeights,
                onSave: { updated in
                    onUpdateGrade(updated)
                },
                onDelete: {
                    onDeleteGrade(item.id)
                }
            )
        }
        .confirmationDialog(
            "Очистить все оценки?",
            isPresented: $showClearConfirmation,
            titleVisibility: .visible
        ) {
            Button("Очистить (\(grades.count))", role: .destructive) {
                onClearAll()
            }
            Button("Отмена", role: .cancel) {}
        }
    }

    private var resultCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Средний балл")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.secondary)

                    if let summary {
                        Text(GradeFormatters.formatAverage(summary.weightedAverage))
                            .font(.system(size: 46, weight: .bold, design: .rounded))
                            .monospacedDigit()
                            .contentTransition(.numericText(value: summary.weightedAverage))
                            .animation(.snappy(duration: 0.2), value: summary.weightedAverage)
                    } else {
                        Text("0.00")
                            .font(.system(size: 46, weight: .bold, design: .rounded))
                            .monospacedDigit()
                            .foregroundStyle(.tertiary)
                    }
                }

                Spacer()

                finalGradeBadge
            }

            if let summary {
                thresholdProgressBar(summary: summary)
            }

            HStack(spacing: 8) {
                if let summary {
                    Label(
                        GradeFormatters.pluralizedCountLabel(
                            count: summary.totalCount,
                            one: "оценка",
                            few: "оценки",
                            many: "оценок"
                        ),
                        systemImage: "number"
                    )
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)

                    Text("•")
                        .foregroundStyle(.quaternary)

                    Text("Сумма весов: \(GradeFormatters.formatWeight(summary.totalWeight))")
                        .font(.caption.weight(.medium))
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                } else {
                    Text("Нажмите на оценку ниже")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }

                Spacer()

                Button {
                    showThresholdSheet = true
                } label: {
                    HStack(spacing: 4) {
                        Image(systemName: "dial.medium")
                            .font(.caption2.weight(.semibold))
                        Text("Порог \(GradeFormatters.formatThreshold(settings.roundingThreshold))")
                            .font(.caption.weight(.semibold))
                            .monospacedDigit()
                    }
                    .padding(.horizontal, 9)
                    .padding(.vertical, 5)
                    .background(
                        Capsule()
                            .fill(Color.accentColor.opacity(0.12))
                    )
                    .foregroundStyle(Color.accentColor)
                }
                .buttonStyle(.plain)
            }
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }

    @ViewBuilder
    private var finalGradeBadge: some View {
        if let summary {
            let color = GradeTheme.color(for: summary.roundedGrade)
            VStack(spacing: 2) {
                Text("\(summary.roundedGrade)")
                    .font(.system(size: 36, weight: .heavy, design: .rounded))
                    .monospacedDigit()
                    .contentTransition(.numericText(value: Double(summary.roundedGrade)))
                Text("Итог")
                    .font(.caption2.weight(.semibold))
                    .opacity(0.9)
            }
            .frame(width: 72, height: 72)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(color)
            )
            .foregroundStyle(.white)
            .animation(.snappy(duration: 0.2), value: summary.roundedGrade)
        } else {
            VStack(spacing: 2) {
                Text("—")
                    .font(.system(size: 32, weight: .bold, design: .rounded))
                Text("Итог")
                    .font(.caption2.weight(.medium))
            }
            .frame(width: 72, height: 72)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(Color(.tertiarySystemFill))
            )
            .foregroundStyle(.secondary)
        }
    }

    private func thresholdProgressBar(summary: GradeSummary) -> some View {
        let lowerBound = min(4.0, max(2.0, floor(summary.weightedAverage)))
        let upperBound = lowerBound + 1.0
        let normalizedValue = min(1.0, max(0.0, (summary.weightedAverage - lowerBound) / (upperBound - lowerBound)))
        let thresholdPosition = settings.roundingThreshold
        let barColor = GradeTheme.color(for: summary.roundedGrade)

        return VStack(spacing: 5) {
            GeometryReader { geo in
                let width = geo.size.width
                ZStack(alignment: .leading) {
                    Capsule()
                        .fill(Color(.tertiarySystemFill))
                        .frame(height: 8)

                    Capsule()
                        .fill(barColor)
                        .frame(width: max(8, width * normalizedValue), height: 8)
                        .animation(.snappy(duration: 0.25), value: normalizedValue)

                    RoundedRectangle(cornerRadius: 1.5)
                        .fill(Color.primary.opacity(0.7))
                        .frame(width: 2.5, height: 14)
                        .offset(x: max(0, min(width - 2.5, width * thresholdPosition - 1.25)))
                }
                .frame(maxHeight: .infinity, alignment: .center)
            }
            .frame(height: 14)

            HStack {
                Text(GradeFormatters.formatAverage(lowerBound))
                    .font(.caption2.monospacedDigit())
                    .foregroundStyle(.secondary)
                Spacer()
                Text("Порог \(GradeFormatters.formatAverage(lowerBound + thresholdPosition))")
                    .font(.caption2.weight(.medium).monospacedDigit())
                    .foregroundStyle(.secondary)
                Spacer()
                Text(GradeFormatters.formatAverage(upperBound))
                    .font(.caption2.monospacedDigit())
                    .foregroundStyle(.secondary)
            }
        }
    }

    @ViewBuilder
    private var targetHintCard: some View {
        if let summary {
            VStack(alignment: .leading, spacing: 10) {
                if summary.roundedGrade == 5 {
                    HStack(spacing: 10) {
                        Image(systemName: "checkmark.seal.fill")
                            .font(.title3)
                            .foregroundStyle(GradeTheme.color(for: 5))
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Итоговая пятёрка достигнута")
                                .font(.subheadline.weight(.semibold))
                            if let margin = summary.marginAboveCurrentThreshold {
                                let floor5 = GradeEngine.requiredAverage(for: 5, threshold: settings.roundingThreshold)
                                Text("Запас над порогом \(GradeFormatters.formatAverage(floor5)): +\(GradeFormatters.formatAverage(margin))")
                                    .font(.caption)
                                    .monospacedDigit()
                                    .foregroundStyle(.secondary)
                            }
                        }
                        Spacer()
                    }
                } else if let target = effectiveTargetGrade {
                    let requiredAvg = GradeEngine.requiredAverage(for: target, threshold: settings.roundingThreshold)
                    let recs = GradeEngine.recommendations(
                        currentItems: grades,
                        targetGrade: target,
                        threshold: settings.roundingThreshold,
                        activeWeight: activeWeight
                    )

                    HStack(alignment: .center) {
                        HStack(spacing: 6) {
                            Image(systemName: "target")
                                .font(.subheadline.weight(.semibold))
                                .foregroundStyle(GradeTheme.color(for: target))
                            Text("До \(target) (от \(GradeFormatters.formatAverage(requiredAvg)))")
                                .font(.subheadline.weight(.semibold))
                                .monospacedDigit()
                        }

                        Spacer()

                        if availableTargets.count > 1 {
                            HStack(spacing: 4) {
                                ForEach(availableTargets, id: \.self) { candidate in
                                    let isSelected = candidate == target
                                    Button {
                                        selectedTargetGrade = candidate
                                    } label: {
                                        Text("До \(candidate)")
                                            .font(.caption.weight(.semibold))
                                            .padding(.horizontal, 8)
                                            .padding(.vertical, 4)
                                            .background(
                                                Capsule()
                                                    .fill(isSelected ? GradeTheme.color(for: candidate) : Color(.tertiarySystemFill))
                                            )
                                            .foregroundStyle(isSelected ? Color.white : Color.primary)
                                    }
                                    .buttonStyle(.plain)
                                }
                            }
                        }
                    }

                    if recs.isEmpty {
                        Text("Нужно больше 99 оценок, чтобы достичь \(GradeFormatters.formatAverage(requiredAvg))")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    } else {
                        VStack(spacing: 6) {
                            ForEach(recs) { rec in
                                HStack(spacing: 8) {
                                    Text("\(rec.gradeToAdd)")
                                        .font(.caption.weight(.heavy))
                                        .frame(width: 22, height: 22)
                                        .background(Circle().fill(GradeTheme.color(for: rec.gradeToAdd)))
                                        .foregroundStyle(.white)

                                    Text("Ещё \(rec.countNeeded) \(GradeFormatters.pluralizedGradeNoun(grade: rec.gradeToAdd, count: rec.countNeeded))")
                                        .font(.subheadline.weight(.medium))

                                    Text("×\(GradeFormatters.formatWeight(rec.weight))")
                                        .font(.caption.weight(.semibold))
                                        .monospacedDigit()
                                        .padding(.horizontal, 6)
                                        .padding(.vertical, 2)
                                        .background(
                                            Capsule()
                                                .fill(Color(.tertiarySystemFill))
                                        )
                                        .foregroundStyle(.secondary)

                                    Spacer()

                                    Text("→ \(GradeFormatters.formatAverage(rec.resultingAverage))")
                                        .font(.caption.weight(.semibold))
                                        .monospacedDigit()
                                        .foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                }
            }
            .padding(14)
            .background(
                RoundedRectangle(cornerRadius: 18, style: .continuous)
                    .fill(Color(.secondarySystemGroupedBackground))
            )
        }
    }

    private var gradesListCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Оценки")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.secondary)

                if !grades.isEmpty {
                    Text("Нажмите на оценку для редактирования")
                        .font(.caption2)
                        .foregroundStyle(.tertiary)
                }

                Spacer()

                if !grades.isEmpty {
                    Button(role: .destructive) {
                        if grades.count >= 4 {
                            showClearConfirmation = true
                        } else {
                            onClearAll()
                        }
                    } label: {
                        Text("Очистить")
                            .font(.caption.weight(.semibold))
                    }
                    .buttonStyle(.plain)
                    .foregroundStyle(.red)
                }
            }

            if grades.isEmpty {
                VStack(spacing: 8) {
                    Image(systemName: "graduationcap")
                        .font(.title2)
                        .foregroundStyle(.tertiary)
                    Text("Список оценок пуст")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.secondary)
                    Text("Выберите коэффициент или пресет и нажимайте оценки от 2 до 5")
                        .font(.caption)
                        .foregroundStyle(.tertiary)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 24)
            } else {
                FlowLayout(spacing: 8, lineSpacing: 8) {
                    ForEach(grades) { item in
                        gradeChip(item)
                    }
                }
                .animation(.snappy(duration: 0.2), value: grades)
            }
        }
        .padding(14)
        .background(
            RoundedRectangle(cornerRadius: 18, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }

    private func gradeChip(_ item: GradeItem) -> some View {
        let color = GradeTheme.color(for: item.value)
        return Button {
            editingGrade = item
        } label: {
            HStack(spacing: 5) {
                Text("\(item.value)")
                    .font(.headline.weight(.bold))
                    .monospacedDigit()
                    .foregroundStyle(color)

                if abs(item.weight - 1.0) > 1e-4 {
                    Text("×\(GradeFormatters.formatWeight(item.weight))")
                        .font(.caption2.weight(.bold))
                        .monospacedDigit()
                        .padding(.horizontal, 5)
                        .padding(.vertical, 2)
                        .background(
                            Capsule()
                                .fill(color.opacity(0.18))
                        )
                        .foregroundStyle(color)
                }

                if let label = item.label, !label.isEmpty, !label.contains("×") {
                    Text(label)
                        .font(.caption2.weight(.medium))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }
            .padding(.horizontal, 11)
            .padding(.vertical, 7)
            .background(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .fill(color.opacity(0.11))
            )
            .overlay(
                RoundedRectangle(cornerRadius: 12, style: .continuous)
                    .strokeBorder(color.opacity(0.24), lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }
}

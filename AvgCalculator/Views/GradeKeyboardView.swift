import SwiftUI

struct GradeKeyboardView: View {
    let availableWeights: [Double]
    let presets: [KeyboardPreset]
    @Binding var activeWeight: Double
    @Binding var activeLabel: String?
    let canDelete: Bool

    let onAddGrade: (Int, Double, String?) -> Void
    let onBackspace: () -> Void
    let onClearAll: () -> Void
    let onOpenCustomWeight: () -> Void
    let onOpenPresetManager: () -> Void

    @State private var tapFeedbackCounter = 0
    @State private var deleteFeedbackCounter = 0

    private var displayedWeights: [Double] {
        var list = availableWeights
        if !list.contains(where: { abs($0 - activeWeight) < 1e-4 }) {
            list.append(activeWeight)
            list.sort()
        }
        return list
    }

    var body: some View {
        VStack(spacing: 10) {
            weightSelectorRow
            presetsRow
            gradeKeysRow
        }
        .padding(.horizontal, 12)
        .padding(.top, 10)
        .padding(.bottom, 10)
        .background(.regularMaterial)
        .overlay(alignment: .top) {
            Divider()
        }
        .sensoryFeedback(.impact(weight: .light), trigger: tapFeedbackCounter)
        .sensoryFeedback(.impact(weight: .medium), trigger: deleteFeedbackCounter)
    }

    private var weightSelectorRow: some View {
        HStack(spacing: 6) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    Text("Вес:")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                        .padding(.trailing, 2)

                    ForEach(displayedWeights, id: \.self) { weight in
                        let isSelected = abs(activeWeight - weight) < 1e-4 && activeLabel == nil
                        let isWeightMatch = abs(activeWeight - weight) < 1e-4
                        Button {
                            activeWeight = weight
                            activeLabel = nil
                            tapFeedbackCounter += 1
                        } label: {
                            Text("×\(GradeFormatters.formatWeight(weight))")
                                .font(.subheadline.weight(isWeightMatch ? .bold : .medium))
                                .monospacedDigit()
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(
                                    Capsule()
                                        .fill(isSelected ? Color.accentColor : (isWeightMatch ? Color.accentColor.opacity(0.18) : Color(.secondarySystemFill)))
                                )
                                .foregroundStyle(isSelected ? Color.white : (isWeightMatch ? Color.accentColor : Color.primary))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Коэффициент \(GradeFormatters.formatWeight(weight))")
                    }
                }
                .padding(.horizontal, 2)
            }

            Button {
                onOpenCustomWeight()
            } label: {
                HStack(spacing: 3) {
                    Image(systemName: "plus")
                        .font(.caption.weight(.bold))
                    Text("Свой")
                        .font(.caption.weight(.semibold))
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(
                    Capsule()
                        .strokeBorder(Color.accentColor.opacity(0.45), lineWidth: 1)
                        .background(Capsule().fill(Color.accentColor.opacity(0.10)))
                )
                .foregroundStyle(Color.accentColor)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Задать свой коэффициент")
        }
    }

    private var presetsRow: some View {
        HStack(spacing: 6) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(presets) { preset in
                        presetButton(for: preset)
                    }
                }
                .padding(.horizontal, 2)
            }

            Button {
                onOpenPresetManager()
            } label: {
                Image(systemName: "slider.horizontal.3")
                    .font(.subheadline.weight(.semibold))
                    .frame(width: 34, height: 32)
                    .background(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .fill(Color(.secondarySystemFill))
                    )
                    .foregroundStyle(.primary)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Настроить пресеты")
        }
    }

    @ViewBuilder
    private func presetButton(for preset: KeyboardPreset) -> some View {
        switch preset.kind {
        case .weightProfile:
            let isSelected = activeLabel == preset.title && abs(activeWeight - preset.weight) < 1e-4
            Button {
                if isSelected {
                    activeLabel = nil
                } else {
                    activeWeight = preset.weight
                    activeLabel = preset.title
                }
                tapFeedbackCounter += 1
            } label: {
                HStack(spacing: 5) {
                    Image(systemName: preset.symbolName)
                        .font(.caption2.weight(.semibold))
                    Text(preset.title)
                        .font(.caption.weight(.semibold))
                        .lineLimit(1)
                    Text("×\(GradeFormatters.formatWeight(preset.weight))")
                        .font(.caption2.weight(.bold))
                        .monospacedDigit()
                        .opacity(isSelected ? 0.9 : 0.7)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .background(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .fill(isSelected ? Color.accentColor : Color(.tertiarySystemBackground))
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(isSelected ? Color.clear : Color.primary.opacity(0.08), lineWidth: 1)
                )
                .foregroundStyle(isSelected ? Color.white : Color.primary)
            }
            .buttonStyle(.plain)

        case .quickGrade:
            let grade = preset.gradeValue ?? 5
            let gradeColor = GradeTheme.color(for: grade)
            Button {
                onAddGrade(grade, preset.weight, preset.title)
                tapFeedbackCounter += 1
            } label: {
                HStack(spacing: 5) {
                    Text("\(grade)")
                        .font(.caption.weight(.heavy))
                        .frame(width: 18, height: 18)
                        .background(Circle().fill(gradeColor))
                        .foregroundStyle(.white)
                    Text(preset.title)
                        .font(.caption.weight(.semibold))
                        .lineLimit(1)
                    if abs(preset.weight - 1.0) > 1e-4 && !preset.title.contains("×") {
                        Text("×\(GradeFormatters.formatWeight(preset.weight))")
                            .font(.caption2.weight(.bold))
                            .monospacedDigit()
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(.leading, 6)
                .padding(.trailing, 10)
                .padding(.vertical, 6)
                .background(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .fill(gradeColor.opacity(0.13))
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 10, style: .continuous)
                        .strokeBorder(gradeColor.opacity(0.28), lineWidth: 1)
                )
                .foregroundStyle(.primary)
            }
            .buttonStyle(.plain)
        }
    }

    private var gradeKeysRow: some View {
        HStack(spacing: 8) {
            ForEach([2, 3, 4, 5], id: \.self) { grade in
                gradeKeyButton(grade: grade)
            }

            Button {
                guard canDelete else { return }
                onBackspace()
                deleteFeedbackCounter += 1
            } label: {
                VStack(spacing: 2) {
                    Image(systemName: "delete.left.fill")
                        .font(.title3.weight(.semibold))
                    Text("Удалить")
                        .font(.system(size: 9, weight: .medium))
                }
                .frame(width: 58, height: 56)
                .background(
                    RoundedRectangle(cornerRadius: 14, style: .continuous)
                        .fill(Color(.secondarySystemFill))
                )
                .foregroundStyle(canDelete ? Color.primary : Color.secondary.opacity(0.45))
            }
            .buttonStyle(.plain)
            .disabled(!canDelete)
            .simultaneousGesture(
                LongPressGesture(minimumDuration: 0.6).onEnded { _ in
                    guard canDelete else { return }
                    onClearAll()
                    deleteFeedbackCounter += 1
                }
            )
            .accessibilityLabel("Удалить последнюю оценку")
        }
    }

    private func gradeKeyButton(grade: Int) -> some View {
        let color = GradeTheme.color(for: grade)
        return Button {
            onAddGrade(grade, activeWeight, activeLabel)
            tapFeedbackCounter += 1
        } label: {
            VStack(spacing: 1) {
                Text("\(grade)")
                    .font(.system(size: 26, weight: .bold, design: .rounded))
                    .monospacedDigit()

                if let activeLabel {
                    Text("\(activeLabel) ×\(GradeFormatters.formatWeight(activeWeight))")
                        .font(.system(size: 9, weight: .semibold))
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                        .opacity(0.92)
                } else if abs(activeWeight - 1.0) > 1e-4 {
                    Text("×\(GradeFormatters.formatWeight(activeWeight))")
                        .font(.system(size: 11, weight: .semibold, design: .rounded))
                        .monospacedDigit()
                        .opacity(0.92)
                }
            }
            .frame(maxWidth: .infinity)
            .frame(height: 56)
            .background(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .fill(color)
            )
            .foregroundStyle(.white)
            .shadow(color: color.opacity(0.22), radius: 3, y: 2)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Добавить оценку \(grade) с весом \(GradeFormatters.formatWeight(activeWeight))")
    }
}

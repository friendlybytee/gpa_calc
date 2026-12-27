import SwiftUI
import SwiftData

struct SubjectsTab: View {
    @Environment(\.modelContext) private var modelContext
    @Environment(SettingsStore.self) private var settings
    @Query(sort: \Subject.sortOrder) private var subjects: [Subject]

    @State private var showAddSubject = false
    @State private var editingSubject: Subject? = nil
    @State private var showThresholdSheet = false
    @State private var showSettings = false
    @State private var showOCRImport = false
    @State private var importBannerText: String? = nil

    private var overallSummary: SubjectsOverallSummary {
        GradeEngine.overallSummary(
            subjectGrades: subjects.map(\.gradeItems),
            threshold: settings.roundingThreshold
        )
    }

    var body: some View {
        NavigationStack {
            Group {
                if subjects.isEmpty {
                    ContentUnavailableView {
                        Label("Нет предметов", systemImage: "books.vertical")
                    } description: {
                        Text("Добавьте учебные предметы, чтобы хранить оценки отдельно по каждому предмету и видеть общий средний балл.")
                    } actions: {
                        VStack(spacing: 10) {
                            Button {
                                showOCRImport = true
                            } label: {
                                Label("Импорт из Дневника НСО", systemImage: "doc.text.viewfinder")
                                    .fontWeight(.semibold)
                            }
                            .buttonStyle(.borderedProminent)

                            Button {
                                showAddSubject = true
                            } label: {
                                Text("Добавить предмет вручную")
                                    .fontWeight(.medium)
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                } else {
                    List {
                        Section {
                            overallSummaryCard
                                .listRowInsets(EdgeInsets())
                                .listRowBackground(Color.clear)
                        }

                        Section {
                            ForEach(subjects) { subject in
                                NavigationLink(value: subject) {
                                    subjectRow(subject)
                                }
                                .swipeActions(edge: .trailing, allowsFullSwipe: false) {
                                    Button(role: .destructive) {
                                        deleteSubject(subject)
                                    } label: {
                                        Label("Удалить", systemImage: "trash")
                                    }

                                    Button {
                                        editingSubject = subject
                                    } label: {
                                        Label("Изменить", systemImage: "pencil")
                                    }
                                    .tint(.orange)
                                }
                            }
                            .onMove(perform: moveSubjects)
                        } header: {
                            Text("Учебные предметы")
                        }
                    }
                    .listStyle(.insetGrouped)
                }
            }
            .navigationTitle("Предметы")
            .navigationDestination(for: Subject.self) { subject in
                SubjectDetailCalculatorView(subject: subject)
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button {
                        showSettings = true
                    } label: {
                        Image(systemName: "gearshape")
                    }
                    .accessibilityLabel("Настройки")
                }

                ToolbarItemGroup(placement: .topBarTrailing) {
                    Button {
                        showOCRImport = true
                    } label: {
                        Image(systemName: "doc.text.viewfinder")
                    }
                    .accessibilityLabel("Импорт из Дневника НСО")

                    Button {
                        showAddSubject = true
                    } label: {
                        Image(systemName: "plus")
                    }
                    .accessibilityLabel("Добавить предмет")
                }
            }
            .overlay(alignment: .top) {
                if let banner = importBannerText {
                    Text(banner)
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .background(.ultraThinMaterial, in: Capsule())
                        .shadow(color: .black.opacity(0.12), radius: 8, y: 3)
                        .padding(.top, 8)
                        .transition(.move(edge: .top).combined(with: .opacity))
                }
            }
            .sheet(isPresented: $showOCRImport) {
                DnevnikOCRImportView { summary in
                    let subjectsWord = GradeFormatters.pluralizedCountLabel(
                        count: summary.totalTouchedSubjects,
                        one: "предмет",
                        few: "предмета",
                        many: "предметов"
                    )
                    let gradesWord = GradeFormatters.pluralizedCountLabel(
                        count: summary.totalGradesImported,
                        one: "оценка",
                        few: "оценки",
                        many: "оценок"
                    )
                    withAnimation {
                        importBannerText = "Импортировано: \(subjectsWord) (\(gradesWord))"
                    }
                    Task {
                        try? await Task.sleep(for: .seconds(2.8))
                        withAnimation {
                            importBannerText = nil
                        }
                    }
                }
            }
            .sheet(isPresented: $showAddSubject) {
                SubjectEditorSheet(
                    subject: nil,
                    nextSortOrder: (subjects.map(\.sortOrder).max() ?? -1) + 1
                )
            }
            .sheet(item: $editingSubject) { subject in
                SubjectEditorSheet(subject: subject, nextSortOrder: subject.sortOrder)
            }
            .sheet(isPresented: $showThresholdSheet) {
                ThresholdEditorSheet()
            }
            .sheet(isPresented: $showSettings) {
                SettingsView()
            }
        }
    }

    private var overallSummaryCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Общий средний балл")
                        .font(.subheadline.weight(.medium))
                        .foregroundStyle(.secondary)

                    if let avgRounded = overallSummary.averageOfRoundedGrades {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(GradeFormatters.formatAverage(avgRounded))
                                .font(.system(size: 38, weight: .bold, design: .rounded))
                                .monospacedDigit()

                            if let avgExact = overallSummary.averageOfExactAverages {
                                Text("точн. \(GradeFormatters.formatAverage(avgExact))")
                                    .font(.caption.weight(.semibold))
                                    .monospacedDigit()
                                    .foregroundStyle(.secondary)
                            }
                        }
                    } else {
                        Text("—")
                            .font(.system(size: 38, weight: .bold, design: .rounded))
                            .foregroundStyle(.tertiary)
                    }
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
                    .background(Capsule().fill(Color.accentColor.opacity(0.12)))
                    .foregroundStyle(Color.accentColor)
                }
                .buttonStyle(.plain)
            }

            HStack(spacing: 8) {
                ForEach([5, 4, 3, 2], id: \.self) { grade in
                    let count = overallSummary.gradeDistribution[grade] ?? 0
                    let color = GradeTheme.color(for: grade)
                    HStack(spacing: 5) {
                        Text("\(grade)")
                            .font(.caption.weight(.heavy))
                            .frame(width: 20, height: 20)
                            .background(Circle().fill(count > 0 ? color : Color(.tertiarySystemFill)))
                            .foregroundStyle(count > 0 ? Color.white : Color.secondary)

                        Text("\(count)")
                            .font(.subheadline.weight(.semibold))
                            .monospacedDigit()
                            .foregroundStyle(count > 0 ? Color.primary : Color.secondary)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
                    .background(
                        RoundedRectangle(cornerRadius: 10, style: .continuous)
                            .fill(count > 0 ? color.opacity(0.1) : Color(.tertiarySystemFill).opacity(0.5))
                    )
                }
            }

            Text("Оценено предметов: \(overallSummary.subjectCountWithGrades) из \(overallSummary.totalSubjectsCount)")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding(16)
        .background(
            RoundedRectangle(cornerRadius: 20, style: .continuous)
                .fill(Color(.secondarySystemGroupedBackground))
        )
    }

    private func subjectRow(_ subject: Subject) -> some View {
        let subjectSummary = GradeEngine.summarize(subject.gradeItems, threshold: settings.roundingThreshold)
        let subjectColor = GradeTheme.subjectColor(named: subject.colorName)

        return HStack(spacing: 12) {
            Image(systemName: subject.symbolName)
                .font(.body.weight(.semibold))
                .frame(width: 40, height: 40)
                .background(
                    RoundedRectangle(cornerRadius: 12, style: .continuous)
                        .fill(subjectColor.opacity(0.15))
                )
                .foregroundStyle(subjectColor)

            VStack(alignment: .leading, spacing: 3) {
                Text(subject.name)
                    .font(.body.weight(.semibold))
                    .lineLimit(1)

                if let subjectSummary {
                    HStack(spacing: 6) {
                        Text(GradeFormatters.formatAverage(subjectSummary.weightedAverage))
                            .font(.subheadline.weight(.semibold))
                            .monospacedDigit()
                            .foregroundStyle(GradeTheme.color(for: subjectSummary.roundedGrade))

                        Text("•")
                            .foregroundStyle(.quaternary)

                        Text(
                            GradeFormatters.pluralizedCountLabel(
                                count: subjectSummary.totalCount,
                                one: "оценка",
                                few: "оценки",
                                many: "оценок"
                            )
                        )
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    }
                } else {
                    Text("Нет оценок")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            Spacer()

            if let subjectSummary {
                let badgeColor = GradeTheme.color(for: subjectSummary.roundedGrade)
                Text("\(subjectSummary.roundedGrade)")
                    .font(.title3.weight(.heavy))
                    .monospacedDigit()
                    .frame(width: 38, height: 38)
                    .background(
                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                            .fill(badgeColor)
                    )
                    .foregroundStyle(.white)
            } else {
                Text("—")
                    .font(.headline.weight(.semibold))
                    .frame(width: 38, height: 38)
                    .background(
                        RoundedRectangle(cornerRadius: 11, style: .continuous)
                            .fill(Color(.tertiarySystemFill))
                    )
                    .foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 3)
    }

    private func deleteSubject(_ subject: Subject) {
        modelContext.delete(subject)
        try? modelContext.save()
    }

    private func moveSubjects(from source: IndexSet, to destination: Int) {
        var reordered = subjects
        reordered.move(fromOffsets: source, toOffset: destination)
        for (idx, subject) in reordered.enumerated() {
            subject.sortOrder = idx
        }
        try? modelContext.save()
    }
}

// MARK: - Subject Detail Calculator View

struct SubjectDetailCalculatorView: View {
    @Bindable var subject: Subject

    @Environment(\.modelContext) private var modelContext
    @State private var showEditSubject = false

    var body: some View {
        GradeCalculatorView(
            grades: subject.gradeItems,
            onAddGrade: { value, weight, label in
                let stored = StoredGrade(
                    value: value,
                    weight: weight,
                    label: label,
                    orderIndex: subject.nextOrderIndex(),
                    subject: subject
                )
                modelContext.insert(stored)
                try? modelContext.save()
            },
            onUpdateGrade: { updated in
                if let stored = subject.grades.first(where: { $0.id == updated.id }) {
                    stored.value = updated.value
                    stored.weight = updated.weight
                    stored.label = updated.label
                    try? modelContext.save()
                }
            },
            onDeleteGrade: { id in
                if let stored = subject.grades.first(where: { $0.id == id }) {
                    modelContext.delete(stored)
                    try? modelContext.save()
                }
            },
            onDeleteLast: {
                if let last = subject.orderedGrades.last {
                    modelContext.delete(last)
                    try? modelContext.save()
                }
            },
            onClearAll: {
                for grade in subject.grades {
                    modelContext.delete(grade)
                }
                subject.grades.removeAll()
                try? modelContext.save()
            }
        )
        .navigationTitle(subject.name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    showEditSubject = true
                } label: {
                    Image(systemName: "pencil.circle")
                }
                .accessibilityLabel("Редактировать предмет")
            }
        }
        .sheet(isPresented: $showEditSubject) {
            SubjectEditorSheet(subject: subject, nextSortOrder: subject.sortOrder)
        }
    }
}

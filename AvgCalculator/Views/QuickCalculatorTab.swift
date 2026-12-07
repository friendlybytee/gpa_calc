import SwiftUI

struct QuickCalculatorTab: View {
    @Environment(SettingsStore.self) private var settings

    @State private var showSaveSheet = false
    @State private var showSettings = false
    @State private var savedBannerText: String? = nil

    var body: some View {
        NavigationStack {
            GradeCalculatorView(
                grades: settings.quickGrades,
                onAddGrade: { value, weight, label in
                    let item = GradeItem(value: value, weight: weight, label: label)
                    settings.quickGrades.append(item)
                },
                onUpdateGrade: { updated in
                    if let idx = settings.quickGrades.firstIndex(where: { $0.id == updated.id }) {
                        settings.quickGrades[idx] = updated
                    }
                },
                onDeleteGrade: { id in
                    settings.quickGrades.removeAll { $0.id == id }
                },
                onDeleteLast: {
                    if !settings.quickGrades.isEmpty {
                        settings.quickGrades.removeLast()
                    }
                },
                onClearAll: {
                    settings.quickGrades.removeAll()
                }
            )
            .navigationTitle("Калькулятор")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if !settings.quickGrades.isEmpty {
                    ToolbarItem(placement: .topBarLeading) {
                        Button {
                            showSaveSheet = true
                        } label: {
                            Label("В предмет", systemImage: "folder.badge.plus")
                        }
                    }
                }

                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showSettings = true
                    } label: {
                        Image(systemName: "gearshape")
                    }
                    .accessibilityLabel("Настройки")
                }
            }
            .overlay(alignment: .top) {
                if let banner = savedBannerText {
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
            .sheet(isPresented: $showSaveSheet) {
                SaveToSubjectSheet(gradesToSave: settings.quickGrades) { subjectName in
                    withAnimation {
                        savedBannerText = "Сохранено в «\(subjectName)»"
                    }
                    Task {
                        try? await Task.sleep(for: .seconds(2.2))
                        withAnimation {
                            savedBannerText = nil
                        }
                    }
                }
            }
            .sheet(isPresented: $showSettings) {
                SettingsView()
            }
        }
    }
}

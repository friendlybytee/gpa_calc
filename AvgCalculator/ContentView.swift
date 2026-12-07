import SwiftUI
import SwiftData

struct ContentView: View {
    @Environment(\.modelContext) private var modelContext
    @Environment(SettingsStore.self) private var settings
    @Query private var existingPresets: [KeyboardPreset]

    var body: some View {
        TabView {
            Tab("Калькулятор", systemImage: "function") {
                QuickCalculatorTab()
            }

            Tab("Предметы", systemImage: "books.vertical") {
                SubjectsTab()
            }
        }
        .task {
            seedPresetsIfNeeded()
        }
    }

    private func seedPresetsIfNeeded() {
        guard !settings.presetsSeeded else { return }
        if existingPresets.isEmpty {
            for preset in KeyboardPreset.defaultPresets() {
                modelContext.insert(preset)
            }
            try? modelContext.save()
        }
        settings.presetsSeeded = true
    }
}

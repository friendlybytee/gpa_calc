import SwiftUI
import SwiftData

@main
struct AvgCalculatorApp: App {
    @State private var settings = SettingsStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(settings)
        }
        .modelContainer(for: [Subject.self, StoredGrade.self, KeyboardPreset.self])
    }
}

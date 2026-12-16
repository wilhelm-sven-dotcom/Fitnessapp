import SwiftUI

@main
struct SpotterApp: App {
    var body: some Scene {
        WindowGroup {
            #if DEBUG
            if ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil {
                // Die lokalen Regeltests benötigen weder Netzwerk noch eine gekoppelte Uhr.
                Color.clear
            } else {
                Training().ignoresSafeArea(.container)
            }
            #else
            Training().ignoresSafeArea(.container)
            #endif
        }
    }
}

struct Training: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> TrainingsApp { TrainingsApp() }
    func updateUIViewController(_ controller: TrainingsApp, context: Context) {}
}

import SwiftUI

@main
struct SpotterApp: App {
    var body: some Scene {
        WindowGroup {
            Training().ignoresSafeArea(.container)
        }
    }
}

struct Training: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> TrainingsApp { TrainingsApp() }
    func updateUIViewController(_ controller: TrainingsApp, context: Context) {}
}

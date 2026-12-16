import Foundation

enum WebRegeln {
    static let domain = "fitnessapp-blush.vercel.app"
    static let start = URL(string: "https://\(domain)/")!

    static func intern(_ url: URL?) -> Bool {
        guard let url else { return false }
        return url.scheme == "https" && url.host == domain && (url.port ?? 443) == 443 &&
            url.user == nil && url.password == nil
    }

    static func erlaubt(_ aktion: String, seite: URL?) -> Bool {
        guard intern(seite), let pfad = seite?.path else { return false }
        switch aktion {
        case "gesundheit": return pfad == "/workout" || pfad == "/" || pfad.isEmpty
        case "pause": return pfad == "/workout"
        case "ton", "haptik": return true
        default: return false
        }
    }

    static func pause(_ ende: Double, jetzt: Date) -> Bool {
        let jetztMs = jetzt.timeIntervalSince1970 * 1000
        return ende == 0 || (ende.isFinite && ende > jetztMs && ende <= jetztMs + 3600000)
    }
}

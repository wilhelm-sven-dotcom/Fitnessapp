import XCTest
@testable import Spotter

final class SpotterTests: XCTestCase {
    func testNurTrainingsseitenErlaubenGesundheit() {
        let start = WebRegeln.start
        XCTAssertTrue(WebRegeln.erlaubt("gesundheit", seite: start))
        XCTAssertTrue(WebRegeln.erlaubt("gesundheit", seite: start.appendingPathComponent("workout")))
        XCTAssertFalse(WebRegeln.erlaubt("gesundheit", seite: start.appendingPathComponent("settings")))
        XCTAssertFalse(WebRegeln.erlaubt("pause", seite: start))
        XCTAssertFalse(WebRegeln.erlaubt("unbekannt", seite: start))
    }
    func testNurEigenesDokument() {
        for adresse in ["http://fitnessapp-blush.vercel.app/", "https://fitnessapp-blush.vercel.app.beispiel.de/",
                        "https://fitnessapp-blush.vercel.app:8443/", "https://fremd@fitnessapp-blush.vercel.app/",
                        "file:///workout", "about:blank"] {
            XCTAssertFalse(WebRegeln.intern(URL(string: adresse)))
        }
    }
    func testNurBegrenztePauseAnWatch() {
        let jetzt = Date(timeIntervalSince1970: 100)
        XCTAssertTrue(WebRegeln.pause(0, jetzt: jetzt))
        XCTAssertTrue(WebRegeln.pause(220000, jetzt: jetzt))
        XCTAssertFalse(WebRegeln.pause(99999, jetzt: jetzt))
        XCTAssertFalse(WebRegeln.pause(.infinity, jetzt: jetzt))
        XCTAssertFalse(WebRegeln.pause(4000000, jetzt: jetzt))
    }
}

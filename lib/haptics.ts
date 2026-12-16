import { anIPhone } from "@/lib/ios";

// Die Web-API steuert die Dauer und Pausen, keine Intensität.
// Ohne Unterstützung, etwa in iOS Safari, bleibt die Anzeige sichtbar.
let aktiviert = true;

export function setTrainingVibration(an: boolean): void {
  if (aktiviert && !an) buzz(0); // auch ein laufendes Muster beenden
  aktiviert = an;
}

function buzz(pattern: number | number[], art = "tick"): void {
  if (aktiviert && pattern !== 0 && anIPhone("haptik", { art })) return;
  if (aktiviert && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      /* ignore */
    }
  }
}

/** Feinster Impuls für Stepper-Schritte (±Gewicht/±Wdh). */
export function tick(): void {
  buzz(10);
}

/** Ein bestätigter Satz ist durch zwei kurze Impulse von der Navigation zu unterscheiden. */
export function tap(art?: "satz"): void {
  buzz(art === "satz" ? [65, 55, 110] : 15, art ?? "tippen");
}

/** Drei länger werdende Impulse bei Rekord und Trainingsabschluss. */
export function success(): void {
  buzz([90, 75, 140, 75, 260], "erfolg");
}

/** Kurze Impulse beim Runterzählen. Zwei längere Impulse am Ende sind
 * auch ohne Blick auf die Uhr vom Beginn einer neuen Übung zu unterscheiden. */
export function countdownVibration(signal: "tick" | "start" | "ende"): void {
  if (signal === "tick") buzz(80, "countdown");
  else if (signal === "start") buzz(190, "start");
  else buzz([230, 110, 340], "ende");
}

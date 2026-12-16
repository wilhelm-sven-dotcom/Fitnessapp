/**
 * Hands-free Gym-Modus: Sprachausgabe über die Web Speech API. Jeder
 * Browserzugriff ist abgesichert, damit die App ohne Sprachausgabe
 * unverändert läuft (Aufrufer prüfen `isSpeechSupported`). Für die Eingabe
 * nutzt SatzDiktat die Gerätetastatur oder auf Wunsch ein einzelnes Diktat
 * im Browser und prüft den Text in lib/satzdiktat.ts.
 */

import { getCueVolume } from "@/lib/beep";

// Viele Browser bieten nur webkitSpeechRecognition an. Die Schnittstelle
// gehört noch nicht zu TypeScripts regulären DOM-Typen.
interface Erkennung {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

type Erkenner = new () => Erkennung;
export function sprachErkennung(): Erkenner | undefined {
  if (typeof window === "undefined" || !window.isSecureContext || location.pathname !== "/workout")
    return;
  type Policy = { allowsFeature(name: string): boolean };
  const doc = document as Document & { permissionsPolicy?: Policy; featurePolicy?: Policy };
  const policy = doc.permissionsPolicy ?? doc.featurePolicy;
  // Bei Navigation ohne Neuladen gilt unter Umständen weiterhin die
  // restriktivere Richtlinie des ursprünglichen Dokuments.
  if (policy && !policy.allowsFeature("microphone")) return;
  const w = window as Window & { SpeechRecognition?: Erkenner; webkitSpeechRecognition?: Erkenner };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** Ein Versuch, kein fortlaufendes Zuhören. Ein späteres Ereignis nach
 * Schließen oder Abbruch darf weder Eingabe noch nächsten Satz verändern. */
export function hoereEinenSatz(melde: (text: string | null) => void): () => void {
  const Ctor = sprachErkennung();
  if (!Ctor) throw new Error("Keine Spracherkennung verfügbar");
  const mic = new Ctor();
  mic.lang = "de-DE";
  mic.continuous = false;
  mic.interimResults = false;
  let aktiv = true;
  const abbrechen = () => {
    if (!aktiv) return;
    aktiv = false;
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", hintergrund);
    window.removeEventListener("pagehide", hintergrund);
    mic.onresult = mic.onerror = mic.onend = null;
    try { mic.abort(); } catch { /* bereits beendet */ }
  };
  const fertig = (text: string | null = null) => {
    if (!aktiv) return;
    abbrechen();
    melde(text);
  };
  const hintergrund = () => fertig();
  const timer = window.setTimeout(hintergrund, 15000);
  window.addEventListener("pagehide", hintergrund);
  document.addEventListener("visibilitychange", hintergrund);
  mic.onresult = e => {
    const r = e.results[0];
    if (r?.isFinal) fertig(r[0]?.transcript.trim() || null);
  };
  mic.onerror = mic.onend = hintergrund;
  try {
    mic.start();
  } catch (e) {
    abbrechen();
    throw e;
  }
  return abbrechen;
}

// --- Text-to-speech ---------------------------------------------------------

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Speak a short German phrase. `interrupt` cancels anything still queued. */
export function speak(text: string, opts: { interrupt?: boolean } = {}): void {
  if (!isSpeechSupported() || getCueVolume() === 0) return;
  try {
    const synth = window.speechSynthesis;
    if (opts.interrupt) synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "de-DE";
    u.rate = 1;
    // Leiser drehen wirkt auch auf die Ansage; > 1 bleibt bei TTS Maximum (1).
    u.volume = Math.min(1, Math.max(0, getCueVolume()));
    synth.speak(u);
  } catch {
    /* speech unavailable — silent no-op */
  }
}

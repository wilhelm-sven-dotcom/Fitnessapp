import { ABFALL_MS, ANSTIEG_MS, doppelton, schluss, spitze, type Signal } from "./signale";
import { spieleProbe, stoppeClip } from "./tonprobe";

/** Lokale Signale über Web Audio. Die gewählte Stufe verändert ausschließlich
 *  App-Töne und Ansagen. Keine Änderung der Medienlautstärke des Geräts. */
let ctx: AudioContext | null = null;
let master: DynamicsCompressorNode | null = null;
let cueVolume = 1;
let generation = 0;
const laufend = new Set<OscillatorNode>();

export const TON_STUFEN = [
  { value: 0, label: "Aus" },
  { value: 0.5, label: "Leise" },
  { value: 1, label: "Normal" },
  { value: 2, label: "Laut" },
  { value: 3, label: "Max" },
] as const;

export function setCueVolume(v: number): void {
  cueVolume = Number.isFinite(v) ? Math.min(3, Math.max(0, v)) : 1;
  if (cueVolume === 0) stoppeToene();
}

export function getCueVolume(): number {
  return cueVolume;
}

export function tonBereit(): boolean {
  return ctx?.state === "running" && cueVolume > 0;
}

export function stoppeToene() {
  generation++;
  stoppeClip();
  for (const osc of laufend) {
    try {
      osc.stop();
    } catch {
      /* bereits beendet */
    }
  }
  laufend.clear();
}

function wecke(): Promise<void> | undefined {
  if (ctx && ctx.state !== "running" && ctx.state !== "closed") {
    try {
      return ctx.resume().catch(() => {});
    } catch {
      /* kein Audio verfügbar */
    }
  }
}

/** iOS gibt Audio erst im Tap frei. Nach Sperre bzw. Audio-Unterbrechung
 *  erneut wecken. Töne werden beim Zurückkommen nicht nachgeholt. */
export function primeAudio(): boolean {
  if (typeof window === "undefined" || !cueVolume) return false;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return false;
  if (!ctx || ctx.state === "closed") {
    try {
      ctx = new Ctor();
      master = null;
    } catch {
      return false;
    }
  }
  void wecke();
  return true;
}

/** Nach einer Unterbrechung braucht Safari mitunter einen neuen echten
 * Klick. Nur während des Timers zuhören, keine dauerhaft laufenden Töne. */
export function halteTonBereit(melde: (bereit: boolean) => void): () => void {
  let audio: AudioContext | null = null;
  let timer: ReturnType<typeof setTimeout>;
  function pruefe() {
    clearTimeout(timer);
    if (tonBereit()) melde(true);
    else timer = setTimeout(() => melde(tonBereit()), 600);
  }
  const beiRueckkehr = () => {
    if (document.hidden || !cueVolume) {
      stoppeToene();
      return;
    }
    if (!tonBereit()) primeAudio();
    if (audio !== ctx) {
      audio?.removeEventListener?.("statechange", pruefe);
      audio = ctx;
      audio?.addEventListener?.("statechange", pruefe);
    }
    pruefe();
  };
  beiRueckkehr();
  document.addEventListener("visibilitychange", beiRueckkehr);
  window.addEventListener("pageshow", beiRueckkehr);
  window.addEventListener("focus", beiRueckkehr);
  document.addEventListener("click", beiRueckkehr, true);
  document.addEventListener("keydown", beiRueckkehr, true);
  return () => {
    clearTimeout(timer);
    audio?.removeEventListener?.("statechange", pruefe);
    document.removeEventListener("visibilitychange", beiRueckkehr);
    window.removeEventListener("pageshow", beiRueckkehr);
    window.removeEventListener("focus", beiRueckkehr);
    document.removeEventListener("click", beiRueckkehr, true);
    document.removeEventListener("keydown", beiRueckkehr, true);
  };
}

/** Limiter mit schmalem Knie. Die Lautstärkestufen bleiben hörbar
 *  unterschiedlich, auch wenn Signale beim Phasenwechsel zusammenfallen. */
function bus(audio: AudioContext): AudioNode {
  if (master) return master;
  try {
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -5;
    limiter.knee.value = 3;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.08;
    limiter.connect(audio.destination);
    master = limiter;
    return limiter;
  } catch {
    return audio.destination;
  }
}

/** Das frühere 40-ms-Signal fiel nach dem Anschlag sofort exponentiell ab.
 *  Kurzer weicher Anschlag, deutlich hörbare Haltephase, sanftes Ende. Die
 *  Folge wird auf einer gemeinsamen Audio-Uhr geplant, auch bei hoher UI-Last. */
function abspielen(signal: Signal, nachgeholt = false) {
  if (!ctx || ctx.state === "closed") primeAudio();
  const audio = ctx;
  if (!audio || cueVolume === 0) return;
  const id = ++generation;
  if (audio.state !== "running") {
    // Bei asynchronem resume den aktuellen Ton noch spielen, solange er
    // zum Zeitstand gehört. Keine alten Töne bei einem späteren Tap.
    if (nachgeholt) return;
    const ab = Date.now();
    void wecke()?.then(() => {
      if (id === generation && audio === ctx && Date.now() - ab < 160)
        abspielen(signal, true);
    });
    return;
  }
  const ziel = bus(audio);
  const anfang = audio.currentTime;
  const peak = spitze(signal, cueVolume);
  for (const [hz, dauer, versatz] of signal.toene) {
    try {
      const t = anfang + versatz / 1000;
      const ende = t + dauer / 1000;
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = "triangle";
      osc.frequency.value = hz;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(peak, t + ANSTIEG_MS / 1000);
      amp.gain.setValueAtTime(peak, ende - ABFALL_MS / 1000);
      amp.gain.linearRampToValueAtTime(0, ende);
      osc.connect(amp);
      amp.connect(ziel);
      osc.onended = () => {
        laufend.delete(osc);
        osc.disconnect();
        amp.disconnect();
      };
      osc.start(t);
      osc.stop(ende + 0.01);
      laufend.add(osc);
    } catch {
      /* Ein fehlender Ton hält die Uhr nicht an. */
    }
  }
}

/** Drei ansteigende Doppelpulse, einer pro Sekunde. */
export function beep(rest = 1): void {
  abspielen(doppelton(rest));
}

/** Optionaler, kurzer Taktwechsel ohne Medienplayer oder Spotify-Steuerung.
 * Bei gesperrtem Ton bleibt allein die optische Orientierung aktiv. */
export function tempoTon(hin: boolean): void {
  if (!tonBereit() || laufend.size) return;
  abspielen({ pegel: 0.14, toene: [[hin ? 880 : 554, 95, 0]] });
}

/** Langer, absteigender Dreiklang beim Ende. */
export function beepEnd(medien = false, melde?: (bereit: boolean) => void): void {
  if (!cueVolume) return;
  if (!medien) return abspielen(schluss);
  // Nur auf ausdrücklichen Wunsch. Der Player kann auch andere Musik
  // unterbrechen. Falls der Browser play() ablehnt, Web Audio nutzen.
  let gestartet = false;
  const ab = Date.now();
  const id = ++generation;
  const ersatz = () => {
    if (id !== generation) return;
    melde?.(false);
    if (!gestartet && Date.now() - ab < 600) abspielen(schluss);
  };
  try {
    spieleProbe(cueVolume, stand => {
      if (stand === "Ende") {
        gestartet = true;
        melde?.(true);
      }
      if (stand === "fehler") ersatz();
    }, true);
  } catch {
    ersatz();
  }
}

/** Ein Wechsel endet mit einem aufsteigenden Doppelton. */
export function beepStart(): void {
  abspielen({
    toene: [
      [1046, 155, 0],
      [1568, 260, 200],
    ],
    pegel: 0.28,
  });
}

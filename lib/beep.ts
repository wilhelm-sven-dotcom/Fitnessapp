/** Lokale Signale über Web Audio. Die gewählte Stufe verändert ausschließlich
 *  App-Töne und Ansagen. Keine Änderung der Medienlautstärke des Geräts. */
let ctx: AudioContext | null = null;
let master: DynamicsCompressorNode | null = null;
let cueVolume = 1;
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
  for (const osc of laufend) {
    try {
      osc.stop();
    } catch {
      /* bereits beendet */
    }
  }
  laufend.clear();
}

function wecke(): void {
  if (ctx && ctx.state !== "running" && ctx.state !== "closed") {
    try {
      void ctx.resume().catch(() => {});
    } catch {
      /* kein Audio verfügbar */
    }
  }
}

let weckerAn = false;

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
  wecke();
  if (!weckerAn && typeof document !== "undefined") {
    weckerAn = true;
    const beiRueckkehr = () => {
      if (document.visibilityState === "visible") wecke();
    };
    document.addEventListener("visibilitychange", beiRueckkehr);
    window.addEventListener("pageshow", beiRueckkehr);
    window.addEventListener("focus", beiRueckkehr);
  }
  return true;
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

type Ton = [hz: number, dauerMs: number, verzoegerungMs: number];

/** Das frühere 40-ms-Signal fiel nach dem Anschlag sofort exponentiell ab.
 *  Kurzer weicher Anschlag, deutlich hörbare Haltephase, sanftes Ende. Die
 *  Folge wird auf einer gemeinsamen Audio-Uhr geplant, auch bei hoher UI-Last. */
function abspielen(folge: Ton[], pegel: number) {
  const audio = ctx;
  if (!audio || cueVolume === 0) return;
  if (audio.state !== "running") {
    wecke();
    return;
  }
  const ziel = bus(audio);
  const anfang = audio.currentTime;
  const peak = Math.min(0.82, pegel * cueVolume);
  for (const [hz, dauer, versatz] of folge) {
    try {
      const t = anfang + versatz / 1000;
      const ende = t + dauer / 1000;
      const osc = audio.createOscillator();
      const amp = audio.createGain();
      osc.type = "triangle";
      osc.frequency.value = hz;
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(peak, t + 0.008);
      amp.gain.setValueAtTime(peak, ende - 0.035);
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
  const hz = rest >= 3 ? 1175 : rest === 2 ? 1397 : 1568;
  abspielen(
    [
      [hz, 105, 0],
      [hz, 130, 165],
    ],
    0.24,
  );
}

/** Langer, absteigender Dreiklang beim Ende. */
export function beepEnd(): void {
  abspielen(
    [
      [1760, 155, 0],
      [1397, 155, 200],
      [1046, 305, 400],
    ],
    0.29,
  );
}

/** Ein Wechsel endet mit einem aufsteigenden Doppelton. */
export function beepStart(): void {
  abspielen(
    [
      [1046, 155, 0],
      [1568, 260, 200],
    ],
    0.28,
  );
}

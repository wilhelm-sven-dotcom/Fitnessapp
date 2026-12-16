import { ABFALL_MS, ANSTIEG_MS, doppelton, schluss, spitze } from "./signale";

/** Kurzer Mono-Clip für den Medienplayer. Safari auf dem iPhone kann Web Audio
 *  stummschalten und ignoriert teils Änderungen an HTMLMediaElement.volume.
 *  Deshalb steckt die gewählte Stufe direkt in den 16-Bit-Audiodaten. */
export function probeWav(stufe: number, nurSchluss = false): ArrayBuffer {
  const proMs = 24;
  const samples = (nurSchluss ? 750 : 3750) * proMs;
  const wav = new ArrayBuffer(44 + samples * 2);
  const daten = new DataView(wav);
  const text = (offset: number, tag: string) => {
    for (let i = 0; i < tag.length; i++) daten.setUint8(offset + i, tag.charCodeAt(i));
  };
  text(0, "RIFF");
  daten.setUint32(4, wav.byteLength - 8, true);
  text(8, "WAVEfmt ");
  daten.setUint32(16, 16, true);
  daten.setUint16(20, 1, true); // PCM
  daten.setUint16(22, 1, true); // mono
  daten.setUint32(24, proMs * 1000, true);
  daten.setUint32(28, proMs * 2000, true);
  daten.setUint16(32, 2, true);
  daten.setUint16(34, 16, true);
  text(36, "data");
  daten.setUint32(40, samples * 2, true);

  const folge = nurSchluss ? [schluss] : [doppelton(3), doppelton(2), doppelton(1), schluss];
  for (const [sekunde, signal] of folge.entries()) {
    const peak = spitze(signal, stufe) * 32767;
    for (const [hz, dauer, versatz] of signal.toene) {
      const beginn = (sekunde * 1000 + versatz) * proMs;
      for (let i = 0; i < dauer * proMs; i++) {
        const ms = i / proMs;
        const faktor = Math.min(1, ms / ANSTIEG_MS, (dauer - ms) / ABFALL_MS);
        const phase = (hz * ms) / 1000;
        const dreieck = 1 - 4 * Math.abs(((phase + 0.25) % 1) - 0.5);
        daten.setInt16(44 + (beginn + i) * 2, Math.round(peak * faktor * dreieck), true);
      }
    }
  }
  return wav;
}

export type Probenstand = "startet" | 3 | 2 | 1 | "Ende" | "fertig" | "fehler";

// WebKit erteilt die Wiedergabefreigabe pro Element. Die bewusst gestartete
// Hörprobe und der optionale Endton verwenden denselben Player.
let player: HTMLAudioElement | undefined;
let freigegeben = false;
let aktuell: (() => void) | null = null;
export const medienBereit = () => freigegeben;
export const stoppeClip = () => aktuell?.();

/** play() muss direkt in der Benutzergeste laufen. Der Fortschritt kommt
 *  ausschließlich aus dem Player. Der Timeout erkennt fehlenden Fortschritt. */
export function spieleProbe(
  stufe: number, melde: (stand: Probenstand) => void, nurSchluss = false,
): () => void {
  stoppeClip();
  const audio = player ??= new Audio();
  const url = URL.createObjectURL(new Blob([probeWav(stufe, nurSchluss)], { type: "audio/wav" }));
  let aktiv = true;
  let gestartet = false;
  let timeout: number;
  let letzteZeit = 0;

  const stoppen = () => {
    if (!aktiv) return;
    aktiv = false;
    aktuell = null;
    window.clearTimeout(timeout);
    audio.onplaying = audio.onpause = audio.onended = audio.onerror = audio.ontimeupdate = null;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    URL.revokeObjectURL(url);
  };
  const ende = (stand: "fertig" | "fehler") => {
    if (!aktiv) return;
    freigegeben = stand === "fertig";
    stoppen();
    melde(stand);
  };
  const fehler = () => ende("fehler");
  const warteAufTon = () => {
    window.clearTimeout(timeout);
    timeout = window.setTimeout(fehler, nurSchluss ? (gestartet ? 1400 : 400) : 3000);
  };
  aktuell = stoppen;
  audio.onplaying = () => {
    gestartet = true;
    freigegeben = true;
    warteAufTon();
    if (nurSchluss) melde("Ende");
  };
  audio.onerror = fehler;
  audio.onended = () => ende("fertig");
  audio.onpause = () => {
    if (gestartet && audio.paused && !audio.ended) fehler();
  };
  audio.ontimeupdate = () => {
    if (!aktiv || audio.currentTime <= letzteZeit) return;
    letzteZeit = audio.currentTime;
    warteAufTon();
    if (!nurSchluss) melde(letzteZeit < 1 ? 3 : letzteZeit < 2 ? 2 : letzteZeit < 3 ? 1 : "Ende");
  };
  try {
    melde("startet");
    warteAufTon();
    audio.src = url;
    void audio.play()?.catch(fehler);
  } catch (e) {
    freigegeben = false;
    stoppen();
    throw e;
  }
  return stoppen;
}

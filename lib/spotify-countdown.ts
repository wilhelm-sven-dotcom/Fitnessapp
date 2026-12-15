import type { PlayerState } from "./spotify";

interface Player {
  token(): Promise<string | null>;
  state(token: string): Promise<PlayerState | null>;
  volume(token: string, level: number, deviceId: string): Promise<boolean>;
}

interface Absenkung {
  token: string;
  device: string;
  original: number;
  leise: number;
}

/** Pro Countdown höchstens einmal absenken. Eine laufende Absenkung erst
 *  komplett abschließen, bevor die nächste den Ausgangspegel liest. */
export function spotifyCountdown(player: Player) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let bis = 0;
  let gesperrtBis = 0;
  let absenkung: Promise<Absenkung | null> | null = null;
  let rueckkehr: Promise<void> | null = null;

  function fehler() {
    gesperrtBis = Date.now() + 5 * 60 * 1000;
    return null;
  }

  async function senken(): Promise<Absenkung | null> {
    const token = await player.token();
    if (!token || Date.now() >= bis) return null;
    const jetzt = await player.state(token);
    if (Date.now() >= bis) return null;
    if (!jetzt?.supportsVolume || !jetzt.deviceId) return fehler();
    const { deviceId: device, volumePercent: original } = jetzt;
    if (!jetzt.isPlaying || original == null || original <= 20) return null;
    const leise = Math.max(20, Math.round(original * 0.4));
    if (!(await player.volume(token, leise, device))) return fehler();
    return { token, device, original, leise };
  }

  async function zurueckstellen(aktiv: Promise<Absenkung | null>) {
    // Auch beim Schließen während des PUT dessen Ergebnis abwarten.
    const vorher = await aktiv;
    if (!vorher) return;
    const { token, device, original, leise } = vorher;
    for (let versuch = 0; versuch < 2; versuch++) {
      const jetzt = await player.state(token);
      if (!jetzt) continue;
      // Manuelle Änderung, anderes Gerät oder unbekannter Pegel: nichts anheben.
      if (jetzt.deviceId !== device || !jetzt.supportsVolume || jetzt.volumePercent !== leise)
        return;
      if (await player.volume(token, original, device)) return;
    }
    fehler();
  }

  function restore(): Promise<void> {
    bis = 0;
    if (timer != null) clearTimeout(timer);
    timer = null;
    if (rueckkehr) return rueckkehr;
    if (!absenkung) return Promise.resolve();
    rueckkehr = zurueckstellen(absenkung)
      .catch(() => {
        fehler();
      })
      .finally(() => {
        absenkung = rueckkehr = null;
      });
    return rueckkehr;
  }

  async function duckFor(ms: number): Promise<void> {
    if (ms <= 0) return restore();
    if (rueckkehr || Date.now() < gesperrtBis || !Number.isFinite(ms)) return;
    bis = Math.max(bis, Date.now() + ms);
    if (timer != null) clearTimeout(timer);
    timer = setTimeout(restore, bis - Date.now());
    absenkung ??= senken().catch(fehler);
    await absenkung;
  }

  return { duckFor, restore };
}

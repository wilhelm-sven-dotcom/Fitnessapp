"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import { beep, beepEnd, beepStart, getCueVolume, tonBereit } from "@/lib/beep";
import { absenkDauer, countdownSchritt, type CountdownArt } from "@/lib/countdown";
import { success } from "@/lib/haptics";
import { useCountdown } from "@/lib/use-countdown";
import { isSpeechSupported, speak } from "@/lib/voice";

/** Der gesamte Runner nutzt nur eine Spotify-Verbindung. Ohne diese
 *  Verbindung funktioniert dieselbe Tonfolge vollständig lokal. */
export const CountdownMusik = createContext<((ms: number) => void) | null>(null);

export function useCountdownSignal(
  rest: number,
  art: CountdownArt,
  aktiv: boolean,
  stimme: boolean,
) {
  const musik = useContext(CountdownMusik);
  const vorher = useRef<number | null>(null);
  const leiser = useRef(false);

  useEffect(() => {
    const war = vorher.current;
    vorher.current = aktiv ? rest : null;
    const an = getCueVolume() > 0;
    if (leiser.current && (!aktiv || !an || rest > 5)) {
      musik?.(0);
      leiser.current = false;
    }
    if (!aktiv) return;
    const ms = absenkDauer(war, rest, art);
    if (
      an &&
      musik &&
      ms > 0 &&
      (tonBereit() || (stimme && art !== "wechsel" && isSpeechSupported()))
    ) {
      musik(ms);
      leiser.current = true;
    }
    const signal = countdownSchritt(war, rest, art);
    if (signal === "start" || signal === "ende") {
      // Das Ende soll hörbar bleiben. Der Musik-Timer stellt nach dem
      // Schlussklang selbst zurück, auch wenn direkt der nächste Drill folgt.
      leiser.current = false;
      if (art !== "probe") success();
      if (!an) return;
      if (signal === "start") beepStart();
      else beepEnd();
      if (stimme && art === "pause") speak("Pause vorbei.", { interrupt: true });
      if (stimme && art === "uebung") speak("Zeit erreicht.", { interrupt: true });
    } else if (signal === "tick" && an) {
      beep(rest);
      if (stimme && art !== "wechsel")
        speak(["", "eins", "zwei", "drei"][rest], { interrupt: true });
    } else if (signal === "zehn" && stimme && an) {
      speak("Noch zehn Sekunden", { interrupt: true });
    }
  }, [rest, art, aktiv, stimme, musik]);

  useEffect(
    () => () => {
      if (leiser.current) musik?.(0);
    },
    [musik],
  );
}

/** Eigene Komponente, damit die Sekundenticks nicht die ganze Einheit rendern. */
export function RestCues({ endsAt, voice }: { endsAt: number; voice: boolean }) {
  const left = useCountdown(endsAt);
  useCountdownSignal(left, "pause", true, voice);
  return null;
}

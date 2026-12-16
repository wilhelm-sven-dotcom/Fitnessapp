"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Volume2 } from "lucide-react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { beep, beepEnd, beepStart, getCueVolume, halteTonBereit, primeAudio, tonBereit } from "@/lib/beep";
import { absenkDauer, countdownSchritt, type CountdownArt } from "@/lib/countdown";
import { countdownVibration } from "@/lib/haptics";
import { anIPhone, istIPhoneApp } from "@/lib/ios";
import { medienBereit } from "@/lib/tonprobe";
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
  const { settings } = useTraining();
  const medien = !!settings.medienSchluss && (art === "pause" || art === "uebung");
  const vibration = settings.countdownVibration !== false;
  const laut = settings.cueVolume !== 0;
  const [web, setWeb] = useState(true);
  const [player, setPlayer] = useState(medienBereit);
  const [gesperrt, setGesperrt] = useState(false);
  const vorher = useRef<number | null>(null);
  const leiser = useRef(false);

  useEffect(() => {
    if (aktiv && laut) return halteTonBereit(setWeb);
  }, [aktiv, laut]);

  useEffect(() => {
    const war = vorher.current;
    vorher.current = aktiv ? rest : null;
    const an = getCueVolume() > 0;
    if (leiser.current && (!aktiv || !an || rest > 5 || document.hidden)) {
      musik?.(0);
      leiser.current = false;
    }
    if (!aktiv) return;
    const ms = absenkDauer(war, rest, art);
    if (
      an &&
      !document.hidden &&
      musik &&
      ms > 0 &&
      (tonBereit() || (medien && medienBereit()) || (stimme && art !== "wechsel" && isSpeechSupported()))
    ) {
      musik(ms);
      leiser.current = true;
    }
    const signal = countdownSchritt(war, rest, art);
    if (signal === "start" || signal === "ende") {
      // Das Ende soll hörbar bleiben. Der Musik-Timer stellt nach dem
      // Schlussklang selbst zurück, auch wenn direkt der nächste Drill folgt.
      leiser.current = false;
      if (vibration && art !== "probe") countdownVibration(signal);
      if (!an) return;
      const nativ = !document.hidden && anIPhone("ton", { art: signal, lautstaerke: getCueVolume() });
      if (!nativ) {
        if (signal === "start") beepStart();
        else beepEnd(medien && !document.hidden, setPlayer);
      }
      if (stimme && art === "pause") speak("Pause vorbei.", { interrupt: true });
      if (stimme && art === "uebung") speak("Zeit erreicht.", { interrupt: true });
    } else if (signal === "tick") {
      if (vibration && art !== "probe") countdownVibration("tick");
      if (!an) return;
      if (document.hidden || !anIPhone("ton", { art: "tick", lautstaerke: getCueVolume() })) beep(rest);
      if (stimme && art !== "wechsel")
        speak(["", "eins", "zwei", "drei"][rest], { interrupt: true });
    } else if (signal === "zehn" && stimme && an) {
      speak("Noch zehn Sekunden", { interrupt: true });
    }
  }, [rest, art, aktiv, stimme, musik, medien, vibration]);

  useEffect(
    () => () => {
      if (leiser.current) musik?.(0);
    },
    [musik],
  );

  // Nach einem Kaltstart kann ein echter Tap für die Audiofreigabe nötig
  // sein. Kein zweiter Klang über dem eigentlichen Countdown.
  if (istIPhoneApp() || !aktiv || !laut || rest <= 3 || (medien ? player : web)) return null;
  return (
    <div className="flex items-center justify-between gap-2 rounded-card border-dick border-rand bg-surface-1 px-2 py-1 text-xs text-fg">
      <p className="min-w-0" role="status">
        {gesperrt ? "Ton gesperrt. Prüfe die Audiofreigabe." :
          medien ? "Endton freigeben. Musik kann kurz pausieren." : "Der Countdown ist noch stumm."}
      </p>
      <Button className="shrink-0 gap-1 px-2 text-sm" variant="secondary" type="button" onClick={() => {
        primeAudio();
        if (medien) beepEnd(true, ok => {
          setPlayer(ok);
          setGesperrt(!ok);
        });
        else {
          beep();
          setGesperrt(true);
        }
      }}>
        <Volume2 size={16} aria-hidden /> Ton testen
      </Button>
    </div>
  );
}

/** Eigene Komponente, damit die Sekundenticks nicht die ganze Einheit rendern. */
export function RestCues({ endsAt, voice }: { endsAt: number; voice: boolean }) {
  useEffect(() => {
    anIPhone("pause", { bis: endsAt });
    return () => { anIPhone("pause", { bis: 0 }); };
  }, [endsAt]);
  const left = useCountdown(endsAt);
  const hinweis = useCountdownSignal(left, "pause", true, voice);
  if (left > 3) return hinweis;
  return (
    <div aria-hidden className={left === 0
      ? "pointer-events-none fixed inset-0 rounded-card border-[10px] border-sonne"
      : "pointer-events-none fixed inset-0 rounded-card border-[6px] border-sonne"} />
  );
}

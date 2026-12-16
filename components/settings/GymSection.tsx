"use client";

import { Systemtimer } from "@/components/session/Systemtimer";
import { WatchEinrichtung } from "@/components/workout/WatchEmpfang";
import { Square, Volume2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { setCueVolume as setBeepCueVolume, TON_STUFEN } from "@/lib/beep";
import { spieleProbe, type Probenstand } from "@/lib/tonprobe";
import { anIPhone, istIPhoneApp } from "@/lib/ios";
import { countdownVibration, setTrainingVibration } from "@/lib/haptics";
import { Button } from "@/components/ui/Button";
import { Kicker } from "@/components/ui/Kicker";
import { Segment } from "@/components/ui/Segment";
import { Toggle } from "@/components/ui/Toggle";
import { useTraining } from "@/components/providers/TrainingProvider";

function probenHinweis(stand: Probenstand | null, stufe: number, spotify: boolean) {
  if (!stufe) return "Töne und Ansagen sind aus. Wähle eine Lautstärke zum Probehören.";
  if (stand === "fehler")
    return "Die Wiedergabe wurde blockiert oder unterbrochen. Tippe erneut auf „Probehören“.";
  if (stand === "startet") return "Ton wird gestartet …";
  if (stand === "fertig")
    return "Nichts gehört? Prüfe die Medienlautstärke und ob der Ton über Bluetooth ausgegeben wird.";
  if (stand !== null) return "Du kannst die Lautstärke während der Probe wechseln.";
  return "Die Probe kann Musik kurz pausieren. Für die Trainingstöne am iPhone den Stummmodus ausschalten." +
    (spotify ? " Unter Dienste kannst du Spotify beim Countdown kurz absenken lassen." : "");
}

/** Gym-Modus: alles, was WÄHREND einer Einheit wirkt (Ansagen, Töne, Wake
 *  Lock). Musik-Absenkung steht bei Spotify, ATLAS im Training bei ATLAS,
 *  die Gewichtsstufe beim Ort — dort, wo man sie sucht. */
export function GymSection() {
  const {
    settings,
    spotify,
    nurStudio,
    has,
    disabledExercises,
    setVoiceCues,
    setTechnikVorlesen,
    setTempoSignal,
    setCueVolume,
    setCountdownOption,
    setBikeWarmup,
    setKeepAwake,
  } = useTraining();
  const [stand, setStand] = useState<Probenstand | null>(null);
  const [iphone, setIphone] = useState(false);
  const [vibration, setVibration] = useState(false);
  const stoppen = useRef<(() => void) | null>(null);
  const stufe = settings.cueVolume ?? 1;
  const laeuft = stand !== null && stand !== "fehler" && stand !== "fertig";

  function probe(pegel: number) {
    stoppen.current?.();
    stoppen.current = null;
    if (!pegel) {
      setStand(null);
      return;
    }
    try {
      stoppen.current = spieleProbe(pegel, setStand);
    } catch {
      setStand("fehler");
    }
  }

  useEffect(() => {
    setIphone(istIPhoneApp());
    setVibration(istIPhoneApp() || typeof navigator.vibrate === "function");
    const beiWechsel = () => {
      if (document.hidden) probe(0);
    };
    document.addEventListener("visibilitychange", beiWechsel);
    return () => {
      document.removeEventListener("visibilitychange", beiWechsel);
      stoppen.current?.();
    };
  }, []);

  return (
    <section className="mb-4 rounded-card border-dick border-rand bg-surface-1 p-5">
      <Kicker as="h2" className="mb-4">
        Gym-Modus
      </Kicker>
      <div className="space-y-5">
        <Toggle
          checked={!!settings.voiceCues}
          onChange={setVoiceCues}
          label="Sprach-Ansagen"
          hint="Zählt die letzten drei Sekunden mit und sagt neue Rekorde an. Benötigt Sprachausgabe im Browser."
        />
        <Toggle
          checked={!!settings.technikVorlesen}
          onChange={setTechnikVorlesen}
          label="Techniktipp vorlesen"
          hint="Ein kurzer Hinweis vor dem ersten Arbeitssatz jeder Übung. Du kannst ihn im Training auch antippen."
        />
        <Toggle
          checked={!!settings.tempoSignal}
          onChange={setTempoSignal}
          label="Ton beim Tempowechsel"
          hint="Starte das Tempo bei der Übung. Ein hoher und ein tiefer Ton markieren die Richtungswechsel. Bei ausgeschalteten Signaltönen siehst du nur die Anzeige."
        />
        {nurStudio && (!has("bike") || disabledExercises.includes("block_bike")) ? (
          <p className="text-sm text-muted">
            Du wärmst dich an einem ausgewählten Ausdauergerät oder direkt an der ersten passenden Kraftmaschine auf.
          </p>
        ) : (
          <Toggle
            checked={!!settings.bikeWarmup}
            onChange={setBikeWarmup}
            label="Auf dem Bike aufwärmen"
            hint={nurStudio
              ? "Starte mit zwei bis drei lockeren Minuten auf dem Bike. Sonst wählt die App ein passendes Gerät aus deinem Studio."
              : "Stellt jeder Einheit ein lockeres 3-Minuten-Einrollen voran — nur an Orten, deren Geräteliste ein Bike hat."}
          />
        )}
        <Toggle
          checked={settings.keepAwake !== false}
          onChange={setKeepAwake}
          label="Display bleibt an"
          hint="Spotter bittet das Gerät, den Bildschirm im Training wach zu halten. Der Energiesparmodus kann das verhindern."
        />
        <Systemtimer />
        <WatchEinrichtung />
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg">Signalton-Lautstärke</p>
            <Button
              type="button"
              variant="secondary"
              disabled={!stufe && !laeuft}
              onClick={() => probe(laeuft ? 0 : stufe)}
              className="px-3 py-1.5 text-xs"
            >
              {!laeuft ? (
                <><Volume2 size={14} aria-hidden /> Probehören</>
              ) : (
                <><Square size={14} aria-hidden /> Stopp {stand !== "startet" && <span role="timer">{stand}</span>}</>
              )}
            </Button>
          </div>
          <p className="mb-2 mt-0.5 text-xs leading-relaxed text-muted">
            Drei ansteigende Doppeltöne kündigen das Ende einer Übung oder Pause an.
            Zum Schluss hörst du drei fallende Töne. Mit Kopfhörern bitte leise starten.
          </p>
          <Segment
            label="Signalton-Lautstärke"
            className="[&_button]:px-0.5 [&_button]:text-xs"
            options={TON_STUFEN}
            value={stufe}
            onChange={(v) => {
              probe(laeuft ? v : 0);
              setBeepCueVolume(v);
              setCueVolume(v);
            }}
          />
          <p role="status" className="mt-2 text-xs leading-relaxed text-muted">
            {probenHinweis(stand, stufe, !!spotify.configured)}
          </p>
        </div>
        {iphone ? (
          <Button type="button" variant="secondary" full disabled={!stufe}
            onClick={() => { anIPhone("ton", { art: "ende", lautstaerke: stufe }); countdownVibration("ende"); }}>
            iPhone-Endsignal testen
          </Button>
        ) : <Toggle
          label="Endton über Medienplayer"
          checked={!!settings.medienSchluss}
          onChange={an => setCountdownOption("medienSchluss", an)}
          hint="Hilft, wenn nur die Hörprobe zu hören ist. Der Endton für Sätze und Pausen kann Spotify unterbrechen. Tippe nach dem Einschalten auf „Probehören“."
        />}
        {vibration ? (
          <Toggle
            label="Vibration im Training"
            checked={settings.countdownVibration !== false}
            onChange={an => {
              setCountdownOption("countdownVibration", an);
              setTrainingVibration(an);
              if (an) countdownVibration("ende");
            }}
            hint={iphone ? "Das iPhone bestätigt den Satz und meldet das Pausenende über die Systemhaptik." : "Zwei kurze Impulse bestätigen den Satz. Drei Impulse zählen herunter, zwei lange melden das Ende der Pause. Bei Rekord oder Trainingsende spürst du drei länger werdende Impulse."}
          />
        ) : (
          <p className="text-sm text-muted">
            In diesem Browser ist keine Vibration verfügbar. Das gilt auch für Safari auf dem iPhone. Die letzten drei Sekunden und das Ende sind farbig hervorgehoben.
          </p>
        )}
      </div>
    </section>
  );
}

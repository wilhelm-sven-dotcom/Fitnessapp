"use client";

import { Square, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";
import { primeAudio, setCueVolume as setBeepCueVolume, stoppeToene, TON_STUFEN } from "@/lib/beep";
import { useCountdown } from "@/lib/use-countdown";
import { useCountdownSignal } from "@/components/session/RestCues";
import { Button } from "@/components/ui/Button";
import { Kicker } from "@/components/ui/Kicker";
import { Segment } from "@/components/ui/Segment";
import { Toggle } from "@/components/ui/Toggle";
import { useTraining } from "@/components/providers/TrainingProvider";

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
    setCueVolume,
    setBikeWarmup,
    setKeepAwake,
  } = useTraining();
  const [probeBis, setProbeBis] = useState<number | null>(null);
  const [tonFehlt, setTonFehlt] = useState(false);
  const stufe = settings.cueVolume ?? 1;
  const rest = useCountdown(probeBis);
  useCountdownSignal(rest, "probe", probeBis != null, !!settings.voiceCues);

  useEffect(() => {
    if (probeBis == null) return;
    const timer = window.setTimeout(() => setProbeBis(null), probeBis - Date.now() + 850);
    return () => {
      window.clearTimeout(timer);
      stoppeToene();
    };
  }, [probeBis]);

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
          hint="Der Bildschirm bleibt wach, solange die App offen ist — kein Sperrbildschirm im Gym, auch zwischen den Übungen."
        />
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg">Signalton-Lautstärke</p>
            <Button
              variant="secondary"
              disabled={!stufe}
              onClick={() => {
                if (probeBis != null) {
                  setProbeBis(null);
                  return;
                }
                setBeepCueVolume(stufe);
                const ok = primeAudio();
                setTonFehlt(!ok);
                if (ok) setProbeBis(Date.now() + 4000);
              }}
              className="px-3 py-1.5 text-xs"
            >
              {probeBis == null ? (
                <><Volume2 size={14} aria-hidden /> Probehören</>
              ) : (
                <><Square size={14} aria-hidden /> Stopp <span role="timer">{rest > 3 ? "" : rest || "Ende"}</span></>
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
              setProbeBis(null);
              setBeepCueVolume(v);
              setCueVolume(v);
            }}
          />
          <p role="status" className="mt-2 text-xs leading-relaxed text-muted">
            {!stufe
              ? "Töne und Ansagen sind aus."
              : tonFehlt
                ? "Dein Browser konnte den Ton nicht starten."
                : spotify.configured
                  ? "Die Töne funktionieren auch ohne Spotify-Verbindung. Unter Dienste kannst du die Musik beim Countdown kurz absenken lassen."
                  : "Die Töne funktionieren auch ohne Spotify-Verbindung. Bei lauter Musik probiere die Stufe „Laut“."}
          </p>
        </div>
      </div>
    </section>
  );
}

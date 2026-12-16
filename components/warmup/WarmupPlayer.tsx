"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Pause, Play, Volume2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BewegungsBild } from "@/components/bewegung/BewegungsBild";
import { FigurePanel } from "@/components/figures/FigurePanel";
import { FIG } from "@/components/figures/figureData";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { useTraining } from "@/components/providers/TrainingProvider";
import { EASE_OUT } from "@/lib/motion";
import { beep, primeAudio, setCueVolume as setBeepCueVolume, TON_STUFEN } from "@/lib/beep";
import { useCountdownSignal } from "@/components/session/RestCues";
import { hatBewegung } from "@/lib/bewegung";
import { countdownVibration } from "@/lib/haptics";
import { katalogNr, modellBild } from "@/lib/life-fitness";
import { useOffline } from "@/lib/use-offline";
import { speak } from "@/lib/voice";
import { cn } from "@/lib/utils";
import { youtubeEmbedUrl } from "@/lib/youtube";
import type { WarmupDrill } from "@/lib/warmup";

const SWITCH_SEC = 5;
/** Umschaltbare Signalton-Stufen (zyklisch per Tap im Player). */
const VOL_LABEL = Object.fromEntries(TON_STUFEN.map(({ value, label }) => [value, label]));

export function WarmupPlayer({
  drills,
  voiceOn,
  onClose,
  onFinished,
}: {
  drills: WarmupDrill[];
  voiceOn: boolean;
  onClose: () => void;
  /** Reached the done screen and confirmed — a completed warm-up, unlike
   *  an early exit via „Beenden" (which stays plain onClose). */
  onFinished?: () => void;
}) {
  const total = drills.length;
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(drills[0]?.durationSec ?? 0);
  // Die Restzeit kommt aus der Uhr: `endeRef` ist das Ende des laufenden
  // Abschnitts. Ein heruntergezählter Zähler blieb stehen, sobald das iPhone
  // gesperrt oder die App im Hintergrund war. Bei „Pause“ merkt sich
  // `restMsRef`, wie viel noch offen ist.
  const endeRef = useRef<number>(Date.now() + (drills[0]?.durationSec ?? 0) * 1000);
  const restMsRef = useRef<number | null>(null);
  /** Einen Abschnitt (Übung oder Wechsel) mit `sek` Sekunden starten. */
  const starte = (sek: number) => {
    endeRef.current = Date.now() + sek * 1000;
    restMsRef.current = null;
    setLeft(sek);
  };
  /** "drill" = Übung läuft; "switch" = 5-s-Wechselpause vor der nächsten. */
  const [phase, setPhase] = useState<"drill" | "switch">("drill");
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);

  const current = drills[index];
  const reduce = useReducedMotion();
  const { settings, setCueVolume, warmupVideos } = useTraining();
  const cueVol = settings.cueVolume ?? 1;
  const offline = useOffline();

  // Signalton-Lautstärke direkt im Player durchschalten — mit sofortigem
  // Ton-Feedback in der NEUEN Lautstärke (Modul direkt setzen, dann persistieren).
  const cycleCueVolume = () => {
    const i = TON_STUFEN.findIndex(({ value }) => value === cueVol);
    const next = TON_STUFEN[(i + 1) % TON_STUFEN.length].value;
    setBeepCueVolume(next);
    setCueVolume(next);
    primeAudio();
    beep();
  };

  // Deep-Link / PWA-Relaunch mitten ins Training: kein Button hat primeAudio()
  // aufgerufen → der AudioContext ist suspended und tone() no-opt still.
  // Der ERSTE Tap irgendwo (auch neben den Buttons) entsperrt Audio + Speech.
  useEffect(() => {
    const prime = () => {
      primeAudio();
      try {
        window.speechSynthesis?.resume();
      } catch {
        /* Speech optional */
      }
      document.removeEventListener("pointerdown", prime);
      document.removeEventListener("keydown", prime);
    };
    document.addEventListener("pointerdown", prime);
    document.addEventListener("keydown", prime);
    return () => {
      document.removeEventListener("pointerdown", prime);
      document.removeEventListener("keydown", prime);
    };
  }, []);

  // Announce + (re)start the timer whenever the drill changes.
  useEffect(() => {
    if (done) return;
    const d = drills[index];
    if (!d) return;
    starte(d.durationSec);
    if (index === 0 && settings.countdownVibration !== false) countdownVibration("start");
    if (voiceOn) speak(d.name, { interrupt: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  // Ein Wechsel schließt aufsteigend ab, das Übungsende absteigend.
  const tonHinweis = useCountdownSignal(
    left, phase === "drill" ? "aufwaermen" : "wechsel", !paused && !done, voiceOn,
  );

  // Countdown; bei 0: Drill → 5-s-Wechselpause → nächster Drill (bzw. Done).
  useEffect(() => {
    if (paused || done) return;
    if (left <= 0) {
      if (phase === "drill") {
        if (index + 1 < total) {
          setPhase("switch");
          starte(SWITCH_SEC);
        } else {
          setDone(true);
          if (voiceOn) speak("Aufwärmen fertig. Los geht's.", { interrupt: true });
        }
      } else {
        // Atomar in den nächsten Drill: left SOFORT mitsetzen — sonst sieht
        // dieser Effekt einen Zwischen-Render mit left=0 im Drill-Zustand
        // und pendelt zurück in einen neuen Wechsel (der Drill startet nie).
        setPhase("drill");
        setIndex((i) => i + 1);
        starte(drills[index + 1]?.durationSec ?? 0);
      }
      return;
    }
    // Restzeit aus der Uhr nachführen (4 Hz; gleiche Werte rendern nicht).
    // Nach Sperre oder Hintergrund springt sie sofort auf den echten Stand.
    const tick = () =>
      setLeft(Math.max(0, Math.ceil((endeRef.current - Date.now()) / 1000)));
    const id = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, paused, done, index, total, voiceOn, phase, drills]);

  // Pause hält die Uhr an: Rest merken, beim Weiterlaufen neu ansetzen.
  useEffect(() => {
    if (paused) {
      restMsRef.current = Math.max(0, endeRef.current - Date.now());
    } else if (restMsRef.current != null) {
      endeRef.current = Date.now() + restMsRef.current;
      restMsRef.current = null;
    }
  }, [paused]);

  const skip = () => {
    primeAudio();
    if (index + 1 < total) {
      setPhase("drill");
      setIndex((i) => i + 1);
      starte(drills[index + 1]?.durationSec ?? 0);
    } else {
      setDone(true);
    }
  };

  if (done) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 app-bg px-8 text-center">
        <p className="font-display text-4xl font-extrabold text-fg">Aufgewärmt.</p>
        <p className="max-w-xs text-base text-muted">Jetzt kann es losgehen.</p>
        <Button size="lg" onClick={onFinished ?? onClose} className="mt-2 px-6">
          Zur ersten Übung
        </Button>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center app-bg">
        <Pressable
          onClick={onClose}
          className="rounded-card bg-strong px-6 py-3 text-base font-semibold text-on-strong focus:outline-none"
        >
          Zurück
        </Pressable>
      </div>
    );
  }

  const switching = phase === "switch";
  const next = drills[index + 1];
  const showing = switching && next ? next : current;
  // RAMP-Etikett: Puls / Mobilität / Aktivierung — als Katalogschild.
  const badge =
    showing.phase === "raise"
      ? { label: "Puls" }
      : showing.phase === "mobilise"
        ? { label: "Mobilität" }
        : { label: "Aktivierung" };
  const fig = FIG[showing.figure ?? showing.id];
  // Eigenes Drill-Video (stumm, loopend): Countdown-Töne und Spotify-Ducking
  // bleiben by construction hörbar (mute=1). Offline → Figur-Fallback.
  const embed = offline || showing.modell
    ? null
    : youtubeEmbedUrl(warmupVideos[showing.id], { autoplay: !reduce, loop: true });

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col app-bg"
      style={{
        paddingTop: "calc(env(safe-area-inset-top) + 0.5rem)",
        paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)",
      }}
    >
      {/* top bar */}
      <div className="flex items-center justify-between px-5">
        <Pressable
          onClick={onClose}
          aria-label="Aufwärmen beenden"
          className="-ml-2 flex min-h-11 items-center gap-1.5 rounded-pill px-2 text-base font-semibold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        >
          <X size={20} aria-hidden /> Beenden
        </Pressable>
        <div className="flex items-center gap-3">
          <Pressable
            onClick={cycleCueVolume}
            aria-label={`Signalton-Lautstärke: ${VOL_LABEL[cueVol] ?? "Normal"} — tippen zum Ändern`}
            className="flex min-h-11 items-center gap-1.5 rounded-pill px-2 text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            <Volume2 size={18} aria-hidden />
            <span className="text-sm">{VOL_LABEL[cueVol] ?? "Normal"}</span>
          </Pressable>
          <span className="text-sm tabular-nums text-muted">
            {index + 1} von {total}
          </span>
        </div>
      </div>

      <p className="mt-2 px-5 text-center text-3xs font-bold text-muted">
        Aufwärmen
      </p>

      {/* progress dots — ab >8 Drills kompakt, damit die Reihe auf 320 px trägt */}
      <div className={cn("mt-3 flex justify-center px-5", total > 8 ? "gap-1" : "gap-1.5")}>
        {drills.map((d, i) => (
          <span
            key={d.id}
            className={cn(
              "rounded-pill",
              total > 8 ? "h-1.5" : "h-2",
              i === index ? (total > 8 ? "w-4" : "w-5") : total > 8 ? "w-1.5" : "w-2",
              i <= index ? "bg-fg" : "bg-line",
            )}
          />
        ))}
      </div>

      {/* drill */}
      <div className={cn("flex flex-1 flex-col items-center px-8 text-center",
        showing.modell ? "min-h-0 overflow-y-auto py-3" : "justify-center")}>
        {/* Media-Bühne mit EIGENEM Key (Drill-Id): weil `showing` in der
            Wechsel-Phase schon der NÄCHSTE Drill ist, mountet das iframe im
            5-s-Fenster (Preload) und remountet beim Drill-Start NICHT. */}
        <motion.div
          key={`media:${showing.id}`}
          className={showing.modell ? "mt-auto" : undefined}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4, ease: EASE_OUT }}
        >
          {showing.modell ? (
            <figure className="mb-3">
              <div className="mx-auto flex w-[min(84vw,26rem)] items-center gap-1 overflow-hidden rounded-card border-dick border-rand bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={modellBild(showing.modell)} alt={`Originalfoto · ${showing.modell.label}`}
                  className="h-[clamp(5rem,16dvh,10rem)] min-w-0 flex-1 object-contain p-1" />
                {showing.uebungId && hatBewegung(showing.uebungId) && (
                  <div className="aspect-bild w-[62%] shrink-0">
                    <BewegungsBild
                      id={showing.uebungId}
                      steht={paused || settings.zoetrope === false}
                      titel={`Bewegung: ${showing.name}`}
                    />
                  </div>
                )}
              </div>
              <figcaption className="mt-2 text-sm font-bold text-muted">
                {katalogNr(showing.modell)} · {showing.modell.label}
              </figcaption>
            </figure>
          ) : embed ? (
            <div
              className="mb-3 overflow-hidden rounded-card border-dick border-rand bg-surface-1"
              style={{ height: "min(32vh, 300px)", aspectRatio: "9 / 16" }}
            >
              <iframe
                src={embed}
                title={`YouTube-Video: ${showing.name}`}
                className="h-full w-full"
                style={{ border: 0 }}
                referrerPolicy="strict-origin-when-cross-origin"
                allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
              />
            </div>
          ) : hatBewegung(showing.id) ? (
            // Bewegungsbild: die Übung mit Person, vier Phasen im Wechsel.
            <div className="mb-3 w-72 rounded-card border-dick border-rand bg-surface-1 p-3">
              <p className="px-1 text-left text-3xs font-bold text-muted">
                Übung {index + (switching ? 2 : 1)}
              </p>
              <div className="mt-2 aspect-bild w-full overflow-hidden rounded-inner">
                <BewegungsBild
                  id={showing.id}
                  steht={settings.zoetrope === false}
                  titel={`Bewegung: ${showing.name}`}
                />
              </div>
            </div>
          ) : fig ? (
            <div className="mb-3 w-72 rounded-card border-dick border-rand bg-surface-1 p-3">
              <p className="px-1 text-left text-3xs font-bold text-muted">
                Übung {index + (switching ? 2 : 1)}
              </p>
              <FigurePanel
                label=""
                fig={fig}
                viewKey="side"
                periodMs={showing.periodMs}
                color="var(--fg)"
              />
            </div>
          ) : null}
        </motion.div>
        <motion.div
          key={`${index}:${phase}`}
          className="flex flex-col items-center"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE_OUT }}
        >
          <span className="mb-3 rounded-pill border border-line px-3 py-1 text-3xs font-bold text-muted">
            {switching ? "Wechsel" : badge.label}
          </span>
          <h2 className="font-display text-2xl font-extrabold text-fg">
            {switching ? `Gleich: ${showing.name}` : showing.name}
          </h2>
          <p className="mt-2 max-w-sm text-base leading-relaxed text-muted">
            {switching ? "Position wechseln — gleich weiter" : showing.cue}
          </p>
        </motion.div>
        <p role="timer" className={cn("mt-6 font-display text-readout-lg font-extrabold leading-none tabular-nums",
          !paused && left <= 3 ? "rounded-card bg-sonne px-4 text-sonne-auf" : "text-fg",
          showing.modell && "mb-auto")}>
          {left}
        </p>
      </div>

      {tonHinweis && <div className="mb-2 px-5">{tonHinweis}</div>}
      {/* controls */}
      <div className="flex items-center gap-2 px-5">
        <Pressable
          onClick={skip}
          className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-pill border border-line text-lg font-bold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        >
          Überspringen
        </Pressable>
        <Pressable
          onClick={() => {
            primeAudio();
            setPaused((p) => !p);
          }}
          className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-pill bg-accent text-lg font-bold text-on-accent active:bg-accent-press focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        >
          {paused ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />}{" "}
          {paused ? "Weiter" : "Pause"}
        </Pressable>
      </div>
    </div>
  );
}

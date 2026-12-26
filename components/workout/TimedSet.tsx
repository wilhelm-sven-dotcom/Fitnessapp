"use client";

import { Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { useCountdownSignal } from "@/components/session/RestCues";
import { Systemtimer } from "@/components/session/Systemtimer";
import { Pressable } from "@/components/ui/pressable";
import { primeAudio } from "@/lib/beep";
import { fmtClock } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Das Ziel ist ein Signal, kein automatisch eingetragener Satz. Beim
 *  Anhalten zählt die tatsächlich gehaltene Zeit. Ausdauerblöcke werden
 *  weiterhin mit der selbst gewählten Dauer separat bestätigt. */
export function TimedSet({
  value = "",
  onChange,
  onUhrAktiv,
  zielSek,
  messung,
}: {
  /** Optionaler, wiederaufnehmbarer Timer für den Abschlusslauf. */
  messung?: { start: number | null; sek: number; onZeit: (start: number | null, sek: number) => void };
  value?: string;
  onChange?: (v: string) => void;
  onUhrAktiv?: (aktiv: boolean) => void;
  zielSek: number;
}) {
  const { settings } = useTraining();
  const [start, setStart] = useState<number | null>(messung?.start ?? null);
  const [el, setEl] = useState(() => messung?.start != null
    ? Math.max(0, Math.floor((Date.now() - messung.start) / 1000)) : messung?.sek ?? (Number(value) || 0));
  const run = start != null;
  const ziel = Number.isFinite(zielSek) ? Math.max(0, Math.round(zielSek)) : 0;
  const rest = Math.max(0, ziel - el);
  const fertig = ziel > 0 && rest === 0;
  const schluss = run && ziel > 0 && rest <= 3;

  // Ein Gerätewechsel würde die gestoppte, noch nicht bestätigte
  // Ausdauerzeit verlieren. Bei Halteübungen trägt „Eintragen“ sie ein.
  const offen = run || (!onChange && el > 0);
  useEffect(() => {
    if (!offen || !onUhrAktiv) return;
    onUhrAktiv(true);
    return () => onUhrAktiv(false);
  }, [offen, onUhrAktiv]);

  useEffect(() => {
    if (start == null) return;
    const tick = () => setEl(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    const id = window.setInterval(tick, 150);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, [start]);

  const tonHinweis = useCountdownSignal(rest, "uebung", run && ziel > 0, !!settings.voiceCues);

  const toggle = () => {
    if (start != null) {
      const sek = Math.max(0, Math.floor((Date.now() - start) / 1000));
      setEl(sek);
      setStart(null);
      messung?.onZeit(null, sek);
      if (sek > 0) onChange?.(String(sek));
    } else {
      primeAudio();
      const beginn = Date.now() - el * 1000;
      setStart(beginn);
      messung?.onZeit(beginn, el);
    }
  };
  const reset = () => {
    setStart(null);
    setEl(0);
    messung?.onZeit(null, 0);
    onChange?.("");
  };
  const vorStart = !run && ziel > 0 && el === 0;
  const status = vorStart
    ? "Ziel"
    : fertig
      ? "Zeit erreicht"
      : run && ziel
        ? "Noch"
        : onChange
          ? "Gehalten"
          : "Vergangen";
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      {tonHinweis && <div className="w-full">{tonHinweis}</div>}
      <div
        role="timer"
        aria-label={status}
        className={cn(
          "min-w-0 flex-1 rounded-card py-2 text-center font-display text-2xl font-extrabold tabular-nums",
          schluss ? "bg-sonne text-3xl text-sonne-auf ring-2 ring-rand" : "bg-surface-2 text-fg",
        )}
      >
        <span className="block font-body text-3xs font-bold">{status}</span>
        {fmtClock(vorStart || (run && ziel && !fertig) ? rest : el)}
      </div>
      <Pressable
        onClick={toggle}
        aria-label={run ? "Stoppuhr anhalten" : "Stoppuhr starten"}
        className={cn(
          "flex min-h-[52px] shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-card px-2 text-sm min-[375px]:px-3 font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
          run ? "bg-accent text-on-accent" : "bg-surface-2 text-accent-ink",
        )}
      >
        {run ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        {run ? (onChange ? "Eintragen" : "Halt") : el ? "Weiter" : "Start"}
      </Pressable>
      <Pressable
        onClick={reset}
        aria-label="Stoppuhr zurücksetzen"
        className="flex h-[52px] w-[52px] shrink-0 touch-manipulation items-center justify-center rounded-card bg-surface-2 text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
      >
        <RotateCcw size={20} />
      </Pressable>
      {start != null && ziel > 0 && !fertig && (
        <div className="w-full">
          <Systemtimer endsAt={start + ziel * 1000} kompakt />
        </div>
      )}
    </div>
  );
}

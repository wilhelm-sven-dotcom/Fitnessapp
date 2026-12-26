"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ChevronUp, Minus, Pencil, Plus, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { INTENSITY_OPTIONS, RIR_OPTIONS, Scale } from "@/components/workout/Scale";
import { Pressable } from "@/components/ui/pressable";
import type { NextSetPreview, RestState } from "@/lib/active-session";
import { fmtClock, fmtSatz } from "@/lib/format";
import { useCountdown } from "@/lib/use-countdown";
import { cn } from "@/lib/utils";
import type { SetEntry } from "@/lib/types";

const ZAHLWORT = ["keine", "eine", "zwei", "drei", "vier"];

/** Was die gewählte Stufe bedeutet — steht immer da (feste Dock-Höhe). */
function skalaHinweis(timed: boolean, set: SetEntry): string {
  if (timed) return "1 heißt leicht, 5 heißt am Limit.";
  const v = set.rir;
  if (v == null) return "Wie viele Wiederholungen hättest du noch geschafft?";
  if (v === 0) return "0 heißt: keine Wiederholung mehr möglich.";
  return `${v} heißt: ${ZAHLWORT[v] ?? v} ${v === 1 ? "Wiederholung wäre" : "Wiederholungen wären"} noch gegangen.`;
}

/** Linke und rechte Hälfte der „Als Nächstes“-Zeile. */
function naechstesTeile(n: NextSetPreview): { was: string; werte: string } {
  if (n.kind === "abschluss") return { was: "Abschluss", werte: "" };
  if (n.kind === "cardio")
    return { was: n.exName, werte: `${n.minLow}–${n.minHigh} Min` };
  const werte = fmtSatz(n.weight, n.reps, n.timed);
  if (n.gleich) return { was: `Satz ${n.setNo}`, werte };
  return { was: n.wechsel || n.setNo > 1 ? `${n.exName} · Satz ${n.setNo}` : n.exName, werte };
}

/**
 * Die Satzpause im Dock „spotter“: Restzeit groß (Bricolage), dicker blauer
 * Balken mit Tinte-Rand, was als Nächstes kommt (gestrichelt), ±15 s,
 * „Pause beenden“ und die EINE Frage nach dem eben eingetragenen Satz. Bei 0 steht „Los“, bis der Nutzer weitermacht (die
 * Bewertung soll nicht mit dem Timer verschwinden).
 *
 * Die Restzeit rechnet das Blatt selbst aus der Endzeit (`useCountdown`): so
 * rendert im Sekundentakt nur dieses Blatt, nicht die Trainingsseite.
 */
export function RestPanel({
  endsAt,
  total,
  anpassung,
  atlas,
  gewicht,
  onKorrektur,
  onUndo,
  set,
  timed,
  setNo,
  next,
  markVar,
  onRir,
  onIntensity,
  onAdd,
  onZusatzsatz,
  onSatzEntfernen,
  onMehrPause,
  onSub,
  onSkip,
  onTimer,
  onBesetzt,
}: {
  onBesetzt?: () => void;
  onTimer: () => void;
  /** Ende der Pause, Epoch-Millisekunden. */
  endsAt: number;
  total: number;
  anpassung?: RestState["anpassung"];
  atlas?: React.ReactNode;
  gewicht?: { weniger?: () => void; mehr: () => void; paar: boolean; vorschlagOffen: boolean };
  onKorrektur: () => void;
  onUndo: () => void;
  set: SetEntry | undefined;
  timed: boolean;
  setNo: number;
  /** Was nach der Pause kommt (null: unbekannt → Zeile entfällt). */
  next: NextSetPreview | null;
  /** Farbe des Balkens (Hauptaktion Blau). */
  markVar: string;
  onRir: (v: number) => void;
  onIntensity: (v: number) => void;
  onAdd: () => void;
  onZusatzsatz?: () => void;
  onSatzEntfernen?: () => void;
  onMehrPause?: () => void;
  onSub: () => void;
  onSkip: () => void;
}) {
  const reduce = useReducedMotion();
  const left = useCountdown(endsAt);
  const over = left <= 0;
  const anteil = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const teile = next ? naechstesTeile(next) : null;
  const wechsel = next?.kind === "satz" && next.wechsel;
  // Für Screenreader: einmal beim Start, einmal beim Ende — nicht jede Sekunde.
  const ansage = teile
    ? `${over ? "Pause vorbei." : `Pause ${fmtClock(total)}.`} Als Nächstes: ${teile.was}${teile.werte ? `, ${teile.werte}` : ""}.`
    : over
      ? "Pause vorbei."
      : `Pause ${fmtClock(total)}.`;

  return (
    <section
      aria-label="Satzpause"
      className="max-h-[100dvh] overflow-y-auto overscroll-contain rounded-t-card border-dick border-b-0 border-rand bg-surface-1"
    >
      <div
        className="mx-auto max-w-md px-3 pt-2.5 min-[375px]:px-4"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
      >
        <p className="sr-only" aria-live="polite">
          {ansage}
        </p>
        {atlas}
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <button type="button" aria-label="Pausentimer und Sperrbildschirm" aria-haspopup="dialog"
            className="flex min-h-11 min-w-0 items-center gap-2 text-left" onClick={onTimer}>
            <span className="order-2 text-sm font-bold text-muted">
              <span className="flex items-center gap-0.5 text-accent-ink">
                {over ? "Pause vorbei" : "Pause"} <ChevronUp size={15} aria-hidden />
              </span>
              <span className="block text-xs tabular-nums">von {fmtClock(total)}</span>
            </span>
            <motion.span
              animate={over && !reduce ? { scale: [1, 1.04, 1] } : undefined}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className={cn("origin-left font-display text-4xl font-extrabold leading-none tabular-nums",
                left <= 3 ? "rounded-inner bg-sonne px-2 text-sonne-auf" : "text-fg")}
              aria-hidden
            >
              {over ? "Los" : fmtClock(left)}
            </motion.span>
          </button>
          <div className="flex flex-wrap items-center justify-end gap-1 pb-1">
            {onBesetzt && (
              <Pressable type="button" aria-label="Gerät belegt" aria-haspopup="dialog"
                aria-describedby="pause-ziel" onClick={onBesetzt}
                className="flex min-h-12 shrink-0 touch-manipulation items-center rounded-pill border-dick border-rand bg-sonne px-2.5 font-display text-sm font-extrabold text-sonne-auf">
                Belegt
              </Pressable>
            )}
            {onMehrPause && (
              <Button type="button" className="min-h-12 whitespace-nowrap px-3 text-sm" onClick={onMehrPause}>
                +30 s Pause
              </Button>
            )}
            {onZusatzsatz && (
              <Button type="button" variant="secondary" className="min-h-12 gap-1 whitespace-nowrap px-3 text-sm"
                onClick={onZusatzsatz} aria-label="Einen Satz hinzufügen">
                <Plus size={16} aria-hidden /> 1 Satz
              </Button>
            )}
            {onSatzEntfernen && (
              <Button type="button" variant="secondary" className="min-h-12 gap-0.5 whitespace-nowrap px-1.5 text-sm min-[375px]:px-3"
                onClick={onSatzEntfernen} aria-label="Einen Satz entfernen">
                <Minus size={16} aria-hidden /> 1 Satz
              </Button>
            )}
          </div>
        </div>
        <div
          className="mt-1 h-2.5 overflow-hidden rounded-pill border-dick border-rand bg-surface-1"
          aria-hidden
        >
          <div
            className="h-full"
            style={{
              width: `${Math.round(anteil * 1000) / 10}%`,
              backgroundColor: markVar,
              transition: reduce ? undefined : "width 1s linear",
            }}
          />
        </div>

        {anpassung && (
          <p className="mt-2 text-sm leading-snug text-muted">
            <b className="text-fg">+{anpassung.plus} s {anpassung.bestaetigt ? "übernommen" : "zum Test"}.</b>{" "}
            {anpassung.bestaetigt
              ? "Bei mindestens zwei Vergleichen hieltest du mit dieser Pause mehr Wiederholungen."
              : "Bei längeren Pausen sank deine Wiederholungszahl meist weniger."}
            {" "}Basis sind {anpassung.tage} Trainingstage.
          </p>
        )}

        {teile && (
          <div id="pause-ziel" className="mt-1.5 flex min-h-11 items-center gap-1.5 rounded-inner border-dick border-dashed border-rand px-2 py-1">

            <span className={cn("min-w-0 flex-1 text-base font-semibold text-fg",
              gewicht ? "truncate" : "hyphens-auto leading-snug")}>
              {!gewicht && <span className="block text-3xs font-bold text-muted">{wechsel && "Supersatz · "}Als Nächstes</span>}
              {gewicht?.vorschlagOffen && <span className="block text-3xs font-bold text-muted">Geplant</span>}
              {teile.was}
            </span>
            {gewicht && (
              <Pressable type="button" aria-label="Nächster Satz leichter" disabled={!gewicht.weniger}
                onClick={gewicht.weniger}
                className="flex h-12 w-12 touch-manipulation shrink-0 min-[375px]:h-[52px] min-[375px]:w-[52px] items-center justify-center rounded-pill border-dick border-rand text-fg disabled:opacity-40">
                <Minus size={20} aria-hidden />
              </Pressable>
            )}
            {teile.werte && (
              <span className="shrink-0 text-center text-base font-bold tabular-nums text-fg">
                <span>{teile.werte}</span>
                {gewicht?.paar && <span className="block text-3xs text-muted">je Hantel</span>}
              </span>
            )}
            {gewicht && (
              <Pressable type="button" aria-label="Nächster Satz schwerer" onClick={gewicht.mehr}
                className="flex h-12 w-12 touch-manipulation shrink-0 min-[375px]:h-[52px] min-[375px]:w-[52px] items-center justify-center rounded-pill border-dick border-rand bg-sonne text-sonne-auf">
                <Plus size={20} aria-hidden />
              </Pressable>
            )}
          </div>
        )}

        <div className="mt-2 flex gap-1.5">
          <Pressable
            onClick={onSub}
            aria-label="Pause 15 Sekunden kürzer"
            disabled={over}
            className="flex min-h-12 touch-manipulation shrink-0 items-center justify-center rounded-pill border-dick border-rand bg-surface-1 px-3 font-display text-base font-extrabold tabular-nums text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus disabled:opacity-40"
          >
            −15 s
          </Pressable>
          <Pressable
            onClick={onAdd}
            aria-label="Pause 15 Sekunden länger"
            className="flex min-h-12 touch-manipulation shrink-0 items-center justify-center rounded-pill border-dick border-rand bg-surface-1 px-3 font-display text-base font-extrabold tabular-nums text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            +15 s
          </Pressable>
          <Pressable
            onClick={onSkip}
            className={cn(
              "flex min-h-12 touch-manipulation flex-1 items-center justify-center whitespace-nowrap rounded-pill border-dick border-rand px-2 font-display text-base font-extrabold focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
              over
                ? "bg-accent text-on-accent shadow-hart-sm active:bg-accent-press"
                : "bg-surface-1 text-fg",
            )}
          >
            {wechsel ? "Wechseln" : "Pause beenden"}
          </Pressable>
        </div>

        {set && !set.warmup && (
          <div className="mt-1">
            <div className="flex items-center justify-between gap-1">
              <p className="mr-auto text-sm font-semibold text-fg">{timed ? "Intensität" :
                <><span className="hidden min-[410px]:inline">Wdh. in </span>Reserve</>}</p>
              <Pressable type="button" aria-label="Letzten Satz rückgängig machen" onClick={onUndo}
                className="flex min-h-12 touch-manipulation items-center justify-center gap-1 px-1 text-sm font-bold text-fg">
                <Undo2 size={17} aria-hidden /> Rückgängig
              </Pressable>
              <Pressable type="button" aria-label={`Satz ${setNo} korrigieren`} aria-haspopup="dialog"
                className="flex min-h-12 items-center gap-1 px-1 text-sm font-bold text-accent-ink" onClick={onKorrektur}>
                <Pencil size={15} className="hidden min-[350px]:block" aria-hidden /> Korrigieren
              </Pressable>
            </div>
            {timed ? (
              <Scale className="mt-0" label="" options={INTENSITY_OPTIONS} value={set.intensity} onPick={onIntensity} />
            ) : (
              <Scale className="mt-0" label="" options={RIR_OPTIONS} value={set.rir} onPick={onRir} />
            )}
            <p className="mt-1 text-3xs text-muted">{skalaHinweis(timed, set)}</p>
          </div>
        )}
      </div>
    </section>
  );
}

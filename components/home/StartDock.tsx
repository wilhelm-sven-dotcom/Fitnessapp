"use client";

import { BookOpen, Pencil, Play } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { tap } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/** Fünf Stufen; alles dazwischen geht über „frei“. */
export const BUDGETS = [20, 30, 45, 60, 90];

/**
 * Zeit und Start über der Tab-Leiste (Portal in den NavSlot): die Stufen,
 * „frei“ für jede andere Minutenzahl und „Los geht’s“. Kein
 * Eingabefeld im Dock — „frei“ öffnet ein Blatt mit dem Feld (die
 * iOS-Tastatur verträgt sich nicht mit festen Elementen). Das Blatt bleibt
 * im normalen Baum, nur der Dock-Inhalt wandert ins Portal.
 */
export function StartDock({
  slot,
  budgetMin,
  onBudget,
  onStart,
  startet,
  onPreview,
  locked,
}: {
  /** Ziel über der Tab-Leiste; null → Inhalt steht an Ort und Stelle. */
  slot: HTMLElement | null;
  budgetMin: number;
  onBudget: (min: number) => void;
  onStart: () => void;
  startet: boolean;
  onPreview: () => void;
  /** Einheit läuft schon: nur „Weiter geht’s“, keine Zeitwahl. */
  locked?: boolean;
}) {
  const [freiOffen, setFreiOffen] = useState(false);
  const [frei, setFrei] = useState("");
  const istFrei = !BUDGETS.includes(budgetMin);

  const uebernehme = () => {
    const n = Math.round(Number(frei.replace(",", ".")));
    if (!Number.isFinite(n) || n < 10 || n > 180) return;
    setFreiOffen(false);
    if (n !== budgetMin) onBudget(n);
  };
  const freiGueltig = (() => {
    const n = Math.round(Number(frei.replace(",", ".")));
    return frei.trim() !== "" && Number.isFinite(n) && n >= 10 && n <= 180;
  })();

  const chip = (aktiv: boolean) =>
    cn(
      "flex h-11 min-w-0 flex-1 items-center justify-center rounded-pill border-dick border-rand font-display text-sm font-extrabold tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
      aktiv ? "bg-strong text-on-strong" : "bg-surface-1 text-fg",
    );

  const dock = (
    <div className="mx-auto max-w-md">
      {!locked && (
        <div
          className="mb-2.5 flex items-center gap-[3px] min-[352px]:gap-1.5"
          role="group"
          aria-label="Trainingszeit in Minuten"
        >
          <span className="mr-0.5 hidden text-sm font-bold text-muted min-[380px]:block">Min</span>
          {BUDGETS.map((b) => (
            <Pressable
              key={b}
              disabled={startet}
              onClick={() => onBudget(b)}
              aria-label={`Zeitbudget ${b} Minuten`}
              aria-pressed={budgetMin === b}
              className={chip(budgetMin === b)}
            >
              {b}
            </Pressable>
          ))}
          <Pressable
            onClick={() => {
              setFrei(istFrei ? String(budgetMin) : "");
              setFreiOffen(true);
            }}
            disabled={startet}
            aria-label={
              istFrei ? `Zeitbudget frei, ${budgetMin} Minuten` : "Zeitbudget frei wählen"
            }
            aria-pressed={istFrei}
            className={chip(istFrei)}
          >
            {istFrei ? (
              <>
                {budgetMin}
                <Pencil size={12} className="ml-0.5" aria-hidden />
              </>
            ) : (
              "frei"
            )}
          </Pressable>
        </div>
      )}
      <div className="flex items-stretch gap-2.5">
        <Button
          type="button"
          onClick={onPreview}
          disabled={startet}
          aria-haspopup="dialog"
          variant="secondary"
          className="gap-1.5 rounded-card px-3 text-sm min-[375px]:px-4 min-[375px]:text-base"
        >
          <BookOpen size={17} aria-hidden /> Vorschau
        </Button>
        <Button
          data-testid="start"
          disabled={startet}
          aria-busy={startet}
          size="lg"
          className="min-h-16 min-w-0 flex-1 touch-manipulation gap-1.5 px-2 text-lg disabled:opacity-100 min-[375px]:text-xl"
          onClick={() => {
            tap();
            onStart();
          }}
        >
          {startet ? (
            <span className="size-5 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" aria-hidden />
          ) : (
            <Play size={20} strokeWidth={2.5} aria-hidden />
          )}
          <span aria-live="polite">{startet ? "Öffnet …" : locked ? "Weiter geht’s" : "Los geht’s"}</span>
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {slot ? createPortal(dock, slot) : dock}
      <Sheet open={freiOffen} onClose={() => setFreiOffen(false)} title="Zeit frei wählen">
        <p className="mb-3 text-sm text-muted">
          Wähle 10 bis 180 Minuten. Die App passt den Plan an deine Zeit an.
        </p>
        <div className="flex items-center gap-2">
          <input
            type="number"
            inputMode="numeric"
            min={10}
            max={180}
            value={frei}
            autoFocus
            onChange={(e) => setFrei(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") uebernehme();
            }}
            aria-label="Zeitbudget in Minuten"
            placeholder="z. B. 50"
            className="min-w-0 flex-1 rounded-inner border-dick border-rand bg-surface-1 px-3 py-3 text-lg tabular-nums text-fg placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          />
          <span className="text-base text-muted">Min</span>
        </div>
        <Button size="lg" full onClick={uebernehme} disabled={!freiGueltig} className="mt-4">
          Übernehmen
        </Button>
      </Sheet>
    </>
  );
}

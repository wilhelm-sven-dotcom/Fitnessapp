"use client";

import { ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { kurzhantelAnzahl } from "@/lib/equipment";
import { fmtClock, fmtSatz } from "@/lib/format";
import { restSecFor } from "@/lib/session-time";
import { WECHSEL_SEK } from "@/lib/supersaetze";
import type { Exercise, SetEntry } from "@/lib/types";

/** Im Supersatz beginnt die zweite Übung schon in Runde eins. Dazu
 *  vor dem ersten Arbeitssatz die Aufwärmgewichte BEIDER Seiten zeigen. */
export function SupersatzStart({
  uebungen,
  onBereit,
  onTrennen,
}: {
  uebungen: { ex: Exercise; sets: SetEntry[]; onBesetzt?: () => void }[];
  onBereit: () => void;
  onTrennen: () => void;
}) {
  return (
    <section className="space-y-4 rounded-card border-dick border-rand bg-surface-1 p-4 shadow-hart-sm">
      <div>
        <p className="flex items-center gap-2 text-sm font-bold text-muted">
          <ArrowLeftRight size={16} aria-hidden /> Supersatz
        </p>
        <h2 className="mt-1 font-display text-2xl font-extrabold text-fg">
          Beide Übungen aufwärmen
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Beginne jeweils mit leichtem Gewicht. Ist eine Station belegt, kannst du die Übungen
          einzeln trainieren.
        </p>
      </div>
      {uebungen.map(({ ex, sets, onBesetzt }, i) => {
        const warm = sets.filter((s) => s.warmup);
        return (
          <div className="rounded-inner bg-surface-2 p-3" key={ex.id}>
            <p className="flex items-center gap-2 font-display font-extrabold text-fg">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-accent text-on-accent">
                {i === 0 ? "A" : "B"}
              </span>
              <span className="min-w-0 flex-1 break-words">{ex.name}</span>
              {onBesetzt && (
                <Button type="button" aria-label={`Gerät belegt · ${ex.name}`} aria-haspopup="dialog"
                  variant="secondary" className="shrink-0 bg-sonne px-2 text-sm text-sonne-auf min-[375px]:px-3" onClick={onBesetzt}>
                  Belegt
                </Button>
              )}
            </p>
            <p className="mt-1.5 text-sm font-medium tabular-nums text-muted">
              {warm.length
                ? warm.map((s) => fmtSatz(s.weight, s.reps, false)).join(" · ") +
                  (kurzhantelAnzahl(ex) === 2 ? " je Hantel" : "")
                : "Bei Bedarf einen leichten Satz machen."}
            </p>
          </div>
        );
      })}
      <p className="text-sm leading-relaxed text-fg">
        Danach immer ein Satz A und ein Satz B. Du hast {WECHSEL_SEK} Sekunden zum Wechseln und nach
        B {fmtClock(restSecFor(uebungen[1].ex))} Minuten Pause. Lass dir bei Bedarf mehr Zeit.
      </p>
      <div className="space-y-2">
        <Button full onClick={onBereit}>
          Beide Übungen bereit
        </Button>
        <Button full variant="ghost" onClick={onTrennen}>
          Getrennt trainieren
        </Button>
      </div>
    </section>
  );
}

export function SupersatzStatus({
  seite,
  partner,
  onTrennen,
}: {
  seite: "A" | "B";
  partner: string | null;
  onTrennen: () => void;
}) {
  return (
    <div
      data-testid="supersatz-aktiv"
      className="flex items-center gap-2 rounded-inner bg-surface-2 py-1 pl-3 pr-1"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-fg">Supersatz · {seite}</p>
        <p className="hyphens-auto text-3xs leading-snug text-muted">
          {partner ? `Danach ${partner}` : "Partnerübung erledigt"}
        </p>
      </div>
      <Button variant="secondary" className="shrink-0 px-3 text-sm" onClick={onTrennen}>
        Getrennt weiter
      </Button>
    </div>
  );
}

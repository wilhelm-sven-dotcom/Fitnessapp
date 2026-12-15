"use client";

import { ChevronDown, TrendingUp } from "lucide-react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Card } from "@/components/ui/Card";
import { fmtGewicht } from "@/lib/format";
import { band } from "@/lib/readiness";

const datum = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" });

/** Ein konkreter Schritt, bevorzugt für eine Übung im heutigen Plan.
 *  Die zugrunde liegenden Trainingstage sind bei Bedarf direkt nachlesbar. */
export function PlateauHinweis() {
  const { plateaus, todaySession, todayReadiness, backSafeActive, phase } = useTraining();
  if (!plateaus.length || phase.returning || phase.due || phase.phase === "entlastung" ||
    backSafeActive || (todayReadiness && band(todayReadiness.score) === "low")) return null;

  const heute = new Set(todaySession?.items.map((it) => it.exerciseId));
  const p = plateaus.find((h) => heute.has(h.exId)) ?? plateaus[0];
  return (
    <Card key={p.exId} className="mb-4 pb-2" role="region" aria-label="Dein nächster Schritt">
      <p className="flex items-center gap-2 text-sm font-bold text-muted">
        <TrendingUp size={18} aria-hidden /> Dein nächster Schritt
      </p>
      <h2 className="mt-1 break-words font-display text-xl font-extrabold text-fg">{p.name}</h2>
      <p className="mt-1 text-sm leading-relaxed text-fg">{p.tipp}</p>
      <details className="group mt-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-inner text-sm font-bold text-accent-ink focus-visible:ring-2 focus-visible:ring-fokus [&::-webkit-details-marker]:hidden">
          Trainingstage vergleichen
          <ChevronDown size={18} aria-hidden className="shrink-0 group-open:rotate-180" />
        </summary>
        <p className="mb-2 text-sm leading-relaxed text-muted">{p.grund}</p>
        <table className="mb-2 w-full text-right text-sm tabular-nums text-fg">
          <caption className="sr-only">Durchschnitt pro Satz bei {fmtGewicht(p.gewicht)} kg</caption>
          <thead className="text-muted">
            <tr>
              <th scope="col" className="py-2 text-left">Datum</th>
              <th scope="col">Ø Wdh.</th>
              {p.rir != null && <th scope="col">Ø Reserve</th>}
            </tr>
          </thead>
          <tbody>
            {p.verlauf.map(({ date, wdh, rir }) => (
              <tr key={date} className="border-t border-line">
                <th scope="row" className="py-2 text-left font-medium">{datum.format(new Date(date))}</th>
                <td>{fmtGewicht(wdh)}</td>
                {rir != null && <td>{fmtGewicht(rir)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {p.rir != null && (
          <p className="mb-2 text-xs leading-relaxed text-muted">
            Die Reserve zeigt, wie viele Wiederholungen pro Satz noch möglich gewesen wären.
          </p>
        )}
      </details>
    </Card>
  );
}

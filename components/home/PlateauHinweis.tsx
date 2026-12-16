"use client";

import { ChevronDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { fmtGewicht } from "@/lib/format";
import { tap } from "@/lib/haptics";
import { plateauWechsel } from "@/lib/plateau-wechsel";
import { band } from "@/lib/readiness";
import type { DailySession } from "@/lib/session-model";
import { MUSCLE_LABEL } from "@/lib/volume";

const datum = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" });

/** Ein konkreter Schritt, bevorzugt für eine Übung im heutigen Plan.
 *  Die zugrunde liegenden Trainingstage sind bei Bedarf direkt nachlesbar. */
export function PlateauHinweis({ plan }: { plan?: DailySession | null }) {
  const { plateaus, todaySession, todayReadiness, backSafeActive, phase, setTodaySession,
    trainer, has, allLib, heuteDeaktiviert, settings } = useTraining();
  const [tausch, setTausch] = useState<{ vorher: DailySession; neu: DailySession; name: string } | null>(null);
  if (!plateaus.length || phase.returning || phase.due || phase.phase === "entlastung" ||
    backSafeActive || (todayReadiness && band(todayReadiness.score) === "low")) return null;

  // Nach einer weiteren Änderung oder beim Start keine ältere Fassung mehr einspielen.
  if (plan && tausch && tausch.neu === todaySession) return (
    <Card className="mb-4" role="status">
      <p className="text-sm font-bold text-fg">{tausch.name} steht jetzt in deinem Plan.</p>
      <Button variant="ghost" className="mt-1 px-0 text-accent-ink" onClick={() => {
        tap();
        setTodaySession(tausch.vorher);
        setTausch(null);
      }}>Tausch rückgängig machen</Button>
    </Card>
  );
  const erholung = trainer.watch.some(s => s.id === "last" && s.tone !== "ok") ||
    trainer.directive.kind === "back-doctor";
  const wechsel = plan && todaySession && !erholung
    ? plateauWechsel(todaySession, plan, plateaus, allLib, has, heuteDeaktiviert, settings.athleteProfile?.injuries)
    : undefined;
  const heute = new Set((plan ?? todaySession)?.items.map((it) => it.exerciseId));
  const p = wechsel?.plateau ?? plateaus.find((h) => heute.has(h.exId)) ?? plateaus[0];
  return (
    <Card key={p.exId} className="mb-4 pb-2" role="region" aria-label="Dein nächster Schritt">
      <p className="flex items-center gap-2 text-sm font-bold text-muted">
        <TrendingUp size={18} aria-hidden /> Dein nächster Schritt
      </p>
      <h2 className="mt-1 break-words font-display text-xl font-extrabold text-fg">{p.name}</h2>
      {wechsel && todaySession ? (
        <>
          <p className="mt-1 text-sm leading-relaxed text-fg">
            In {p.tage} Einheiten über mindestens drei Wochen blieben deine Wiederholungen bei {fmtGewicht(p.gewicht)} kg
            fast gleich. Du hattest dabei noch Reserve.
            Probier heute <strong>{wechsel.alternative.name}</strong> für denselben Muskel ({MUSCLE_LABEL[p.muskel]}).
            Wähle die Last für diese Übung neu.
          </p>
          {todaySession.supersatz && !wechsel.neu.supersatz && (
            <p className="mt-1 text-sm text-muted">Der bisherige Supersatz entfällt beim Tausch.</p>
          )}
          <Button full className="mt-3" onClick={() => {
            tap();
            setTausch({ vorher: todaySession, neu: wechsel.neu, name: wechsel.alternative.name });
            setTodaySession(wechsel.neu);
          }}>Für heute tauschen</Button>
        </>
      ) : <p className="mt-1 text-sm leading-relaxed text-fg">{p.tipp}</p>}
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

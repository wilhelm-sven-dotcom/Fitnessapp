"use client";

import { useMemo } from "react";
import { TrendChart } from "@/components/progress/TrendChart";
import { useTraining } from "@/components/providers/TrainingProvider";
import { KENNZAHL, fmtKennzahl, seriesFor } from "@/lib/exercise-series";
import { fmtClock, fmtDate, fmtDateShort, fmtSatz } from "@/lib/format";
import { isFilled, workSets } from "@/lib/stats";
import { studioVerlauf, satzAnzahl, type FruehereSaetze } from "@/lib/lf-uebernahme";
import type { Exercise, GymProfile } from "@/lib/types";

/**
 * „Verlauf“ im Übungsdetail: Bestwert (beschriftet), die letzten drei Sätze
 * und die Kurve je Einheit. Rechnet nur, solange der Reiter offen ist (die
 * Komponente wird erst dann gemountet).
 */
export function GuideVerlauf({ ex, ort }: { ex: Exercise; ort?: GymProfile | null }) {
  const { log: alle } = useTraining();
  const verlauf = useMemo(
    () => (ort?.nurLifeFitness ? studioVerlauf(alle, ort) : null),
    [alle, ort],
  );
  const log = verlauf?.hier ?? alle;
  const uebernommen = verlauf?.uebernommen.filter((e) => e.ziel?.id === ex.id) ?? [];
  const serie = useMemo(() => seriesFor(log, ex.id), [log, ex.id]);
  const letzte = useMemo(() => {
    const out: { date: string; text: string; pause?: number }[] = [];
    const neueste = [...log].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    for (const s of neueste) {
      const e = (s.exercises ?? []).find((x) => x.id === ex.id);
      if (!e) continue;
      const sets = workSets(e.sets ?? []).filter(isFilled);
      for (let i = sets.length - 1; i >= 0 && out.length < 3; i--) {
        const st = sets[i];
        const rir = e.unit !== "Sek" && st.rir != null ? ` · RIR ${st.rir}` : "";
        const text =
          e.unit === "Min"
            ? `${st.reps} Min`
            : `${fmtSatz(st.weight, st.reps, e.unit === "Sek")}${rir}`;
        const sek = st.pauseDavorSek;
        out.push({ date: s.date, text, pause: sek && Number.isInteger(sek) && sek > 0 ? sek : undefined });
      }
      if (out.length >= 3) break;
    }
    return out;
  }, [log, ex.id]);

  if (!serie) {
    if (uebernommen.length) return <AndereStation liste={uebernommen} />;
    return (
      <p className="text-sm leading-relaxed text-muted">
        Noch kein Eintrag. Nach der ersten Einheit mit dieser Übung stehen hier Bestwert, die
        letzten Sätze und die Kurve.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-3xs font-bold text-muted">Bestwert · {KENNZAHL[serie.kind]}</p>
        <p className="mt-1 font-display text-3xl font-extrabold leading-none tabular-nums text-rekord">
          {fmtKennzahl(serie.kind, serie.best)}
        </p>
        <p className="mt-1.5 text-sm text-muted">
          {serie.kind === "weight" ? "aus " : ""}
          <span className="font-semibold tabular-nums text-fg">{serie.bestPt.label}</span> am{" "}
          {fmtDateShort(serie.bestPt.date)}
        </p>
      </div>

      {!!uebernommen.length && <AndereStation liste={uebernommen} />}
      {letzte.length > 0 && (
        <div>
          <p className="mb-1 text-3xs font-bold text-muted">Letzte Sätze</p>
          <ul>
            {letzte.map((l, i) => (
              <li
                key={i}
                className="flex items-baseline justify-between gap-3 border-t border-line-card py-2 first:border-0"
              >
                <span className="text-sm text-muted">{fmtDate(l.date)}</span>
                <span className="text-right text-base font-semibold tabular-nums text-fg">
                  {l.text}
                  {l.pause && <span className="block text-xs font-normal text-muted">{fmtClock(l.pause)} Pause davor</span>}
                </span>
              </li>
            ))}
          </ul>
          {ex.weighted && ex.unit === "Wdh" && letzte.some(l => l.pause) && (
            <p className="mt-1 text-xs leading-relaxed text-muted">
              „Pause beenden“ markiert den Start des nächsten Satzes. Trage auch deine
              Reserve ein, damit der Trainer unterschiedlich lange Pausen vergleichen kann.
            </p>
          )}
        </div>
      )}

      <div>
        <p className="mb-1 text-3xs font-bold text-muted">
          Verlauf · {KENNZAHL[serie.kind]} je Einheit
        </p>
        <TrendChart
          points={serie.points.map((p) => ({ date: p.date, value: p.value, label: p.label }))}
        />
        <p className="mt-1 text-sm text-muted">
          {serie.points.length} {serie.points.length === 1 ? "Einheit" : "Einheiten"} · Antippen und
          ziehen zeigt den Wert.
        </p>
      </div>
    </div>
  );
}

function AndereStation({ liste }: { liste: FruehereSaetze[] }) {
  const n = satzAnzahl(liste);
  return (
    <div className="rounded-inner bg-surface-2 p-3 text-sm text-fg">
      <h4 className="font-bold">
        {n} {n === 1 ? "Satz übernommen" : "Sätze übernommen"}
      </h4>
      <p className="mt-1 text-muted">
        Die frühere Station hat eine andere Mechanik. Die Gewichte dienen als Vergleich. Für neue
        Ziele und Rekorde zählt die aktuelle Station.
      </p>
      {[...liste].reverse().map(({ date, von }, i) => (
        <details key={date + i} open={i === 0} className="mt-2 border-t border-line">
          <summary className="min-h-11 cursor-pointer py-3 font-bold">
            {fmtDateShort(date)} · {von.name}
          </summary>
          {von.sets
            .filter((s) => Number(s.reps) > 0)
            .map((s, j) => (
              <p key={j} className="mb-1 tabular-nums">
                {s.warmup && "Aufwärmen · "}
                {fmtSatz(s.weight, s.reps, von.unit === "Sek")}
                {s.rir != null && ` · RIR ${s.rir}`}
              </p>
            ))}
          {von.note && <p className="break-words text-muted">{von.note}</p>}
        </details>
      ))}
    </div>
  );
}

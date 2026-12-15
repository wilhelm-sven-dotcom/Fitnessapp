"use client";

import type { PhaseState } from "@/lib/periodization";

const ZEITRAEUME = ["Letzte 7 Tage", "Vor 7–13 Tagen", "Vor 14–20 Tagen"];

export function PhaseCard({ phase }: { phase: PhaseState }) {
  return (
    <div className="pb-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-display text-2xl font-extrabold text-fg">{phase.title}</h3>
        {phase.phase === "entlastung" ? (
          <span className="rounded-pill bg-surface-2 px-2.5 py-1 text-3xs font-bold text-fg">
            Aktiv
          </span>
        ) : phase.due ? (
          <span className="rounded-pill border border-warnung px-2.5 py-1 text-3xs font-bold text-warnung">
            Entlastung empfohlen
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-base leading-relaxed text-muted">{phase.focus}</p>

      <h3 className="mt-5 text-sm font-bold text-fg">Krafttage im Vergleich</h3>
      <dl className="mt-3 grid grid-cols-[auto_1fr] items-center gap-3 text-sm">
        {phase.strengthDays.map((tage, i) => (
          <div key={ZEITRAEUME[i]} className="contents">
            <dt className="text-muted">{ZEITRAEUME[i]}</dt>
            <dd className="flex items-center gap-3">
              <span className="h-2 flex-1 overflow-hidden rounded-pill bg-line" aria-hidden>
                <span className="block h-full rounded-pill bg-info" style={{ width: `${(tage / 7) * 100}%` }} />
              </span>
              <span className="w-12 text-right font-semibold tabular-nums text-fg">
                {tage} {tage === 1 ? "Tag" : "Tage"}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Jeder Tag mit Krafttraining zählt einmal. Ausdauer, Aufwärmsätze,
        Rücken-Reset und Entlastung bleiben außen vor.
      </p>

      <div className="mt-5 rounded-inner bg-surface-2 p-3">
        <h3 className="text-sm font-bold text-fg">Deine Belastung</h3>
        <p className="mt-1 text-sm leading-relaxed text-fg">{phase.reason}</p>
      </div>
    </div>
  );
}

"use client";

import { Check } from "lucide-react";
import { Sticker } from "@/components/ui/Sticker";
import { cn } from "@/lib/utils";
import type { LoggedSession } from "@/lib/types";
import { wochenziel } from "@/lib/wochenziel";
import { weekStartMon } from "@/lib/zeit";

const KURZ = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const LANG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export function WochenLeiste({ log, now = new Date() }: { log: LoggedSession[]; now?: Date }) {
  const { tage: krafttage, anzahl, ziel, grund } = wochenziel(log, now);
  const start = weekStartMon(now);
  const aktuell = (now.getDay() + 6) % 7;
  const tage = krafttage.map((erledigt, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { i, nr: d.getDate(), erledigt, heute: i === aktuell, zukunft: i > aktuell };
  });

  return (
    <section aria-label="Diese Woche" className="mb-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-muted">Diese Woche</p>
        <Sticker drehung={-3} className="tabular-nums">
          {anzahl} von {ziel} {ziel === 1 ? "Krafttag" : "Krafttagen"}
        </Sticker>
      </div>
      <ol className="mt-2 grid grid-cols-7 gap-1">
        {tage.map((t) => (
          <li
            key={t.i}
            className="flex flex-col items-center gap-1"
            aria-label={`${LANG[t.i]}, ${t.nr}.${t.heute ? ", heute" : ""}${t.erledigt ? ", trainiert" : ""}`}
          >
            <span aria-hidden className={cn("text-3xs font-bold", t.heute ? "text-fg" : "text-muted")}>
              {KURZ[t.i]}
            </span>
            <span
              aria-hidden
              className={cn(
                "flex aspect-square w-full max-w-10 items-center justify-center rounded-pill border-dick font-display text-sm font-extrabold tabular-nums",
                t.erledigt
                  ? "border-rand bg-accent text-on-accent"
                  : t.heute
                    ? "border-rekord-flaeche bg-surface-1 text-fg"
                    : t.zukunft
                      ? "border-rand bg-surface-1 text-fg"
                      : "border-line bg-surface-1 text-muted",
              )}
            >
              {t.erledigt ? <Check size={16} strokeWidth={3} /> : t.nr}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm leading-snug text-muted">{grund}</p>
    </section>
  );
}

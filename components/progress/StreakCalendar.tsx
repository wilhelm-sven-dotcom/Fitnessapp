"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Card } from "@/components/ui/Card";
import { isoWeek } from "@/lib/format";
import { SPRING } from "@/lib/motion";
import type { LoggedSession } from "@/lib/types";
import { wochenverlauf } from "@/lib/wochenziel";

/** Ein Quadrat je Krafttag. Jede Woche behält ihr damaliges Ziel. */
export function StreakCalendar({ log, now = new Date() }: { log: LoggedSession[]; now?: Date }) {
  const reduce = useReducedMotion();
  const weeks = wochenverlauf(log, now, 5).reverse();

  return (
    <Card className="rounded-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-bold text-fg">Krafttage</p>
        <span className="text-xs text-muted">Trainiert / Ziel</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        {weeks.map((w, wi) => {
          const goalMet = w.anzahl >= w.ziel;
          const cells = Math.max(w.ziel, w.anzahl);
          const d = new Date(now);
          d.setDate(d.getDate() - (4 - wi) * 7);
          const current = wi === 4;
          const label = current ? "Jetzt" : `KW ${isoWeek(d)}`;
          return (
            <div key={wi} className="flex flex-1 flex-col items-center gap-1">
              <div className="mb-1 flex flex-col-reverse gap-1.5" aria-hidden>
                {Array.from({ length: cells }, (_, di) => {
                  const done = di < w.anzahl;
                  const c = done ? (goalMet ? "var(--erfolg)" : "var(--accent)") : null;
                  return (
                    <motion.span
                      key={di}
                      initial={reduce ? false : { opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: wi * 0.06 + di * 0.04, ...SPRING.pop }}
                      className={c ? "h-3 w-3 rounded-xs" : "h-3 w-3 rounded-xs bg-surface-2"}
                      style={c ? { backgroundColor: c } : undefined}
                    />
                  );
                })}
              </div>
              <span className="text-sm font-bold tabular-nums text-fg">
                {w.anzahl}/{w.ziel}
              </span>
              <span className={current ? "text-xs font-bold text-fg" : "text-xs text-muted"}>
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

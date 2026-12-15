"use client";

import { Check, Pencil } from "lucide-react";
import { useMemo } from "react";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { itemDone } from "@/lib/active-session";
import { aktiverSupersatz } from "@/lib/supersaetze";
import { isFilled } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { DailySession } from "@/lib/session-model";
import type { Exercise, SetEntry } from "@/lib/types";

/**
 * Die ganze Einheit im Überblick — per Tipp aus dem Kopf des Steppers.
 * Springen ist ein Tap; Umbauen (tauschen/ergänzen/entfernen) öffnet den
 * bekannten Editor. Geloggte Sätze hängen an der Item-Instanz und überleben.
 */
export function OverviewSheet({
  open,
  onClose,
  session,
  allLib,
  entries,
  zurueckgestellt,
  currentIndex,
  onJump,
  onEdit,
  vorschlag,
}: {
  open: boolean;
  onClose: () => void;
  session: DailySession;
  allLib: Exercise[];
  entries: Record<string, SetEntry[]>;
  zurueckgestellt?: string[];
  currentIndex: number;
  onJump: (index: number) => void;
  onEdit: () => void;
  vorschlag?: { name: string; starten: () => void };
}) {
  const byId = useMemo(() => new Map(allLib.map((e) => [e.id, e])), [allLib]);
  const paar = aktiverSupersatz(session, byId);

  return (
    <Sheet open={open} onClose={onClose} title={session.name}>
      <p className="mb-3 text-xs text-muted">{session.focus}</p>
      {vorschlag && (
        <div className="mb-4 rounded-inner bg-surface-2 p-3">
          <p className="text-sm font-bold text-fg">{vorschlag.name}</p>
          <p className="mt-1 text-sm leading-snug text-muted">
            Sind beide Stationen frei? Wechsle zwischen den Übungen und pausiere nach jeder Runde.
          </p>
          <Pressable
            className="mt-2 min-h-11 rounded-pill border-dick border-rand bg-surface-1 px-4 text-sm font-bold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
            onClick={() => { vorschlag.starten(); onClose(); }}
          >
            Als Supersatz verbinden
          </Pressable>
        </div>
      )}
      <div className="space-y-1.5">
        {session.items.map((it, i) => {
          const ex = byId.get(it.exerciseId);
          if (!ex) return null;
          const sets = entries[it.id] ?? [];
          const work = sets.filter((s) => !s.warmup);
          const done = work.filter(isFilled).length;
          const finished = itemDone(ex, sets);
          const isCurrent = i === currentIndex;
          return (
            <Pressable
              key={it.id}
              onClick={() => {
                onJump(i);
                onClose();
              }}
              className={cn(
                "flex min-h-11 w-full items-center gap-2 rounded-card border px-3 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
                isCurrent
                  ? "border-accent bg-surface-2"
                  : "border-line bg-surface-1",
              )}
            >
              <span
                className={cn(
                  "font-mono text-xs tabular-nums",
                  finished ? "text-status-in" : isCurrent ? "text-accent-ink" : "text-faint",
                )}
              >
                {String(i + 1).padStart(2, "0")}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-sm",
                  finished ? "text-muted" : "font-medium text-fg",
                )}
              >
                {!finished && zurueckgestellt?.includes(it.id) && (
                  <span className="block text-3xs font-bold text-accent-ink">
                    {isCurrent ? "Zurück am Gerät" : "Zurückgestellt"}
                  </span>
                )}
                {paar?.includes(it.id) && (
                  <span className="block text-3xs font-bold text-muted">
                    Supersatz {paar[0] === it.id ? "A" : "B"}
                  </span>
                )}
                {ex.name}
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
                {ex.pattern === "cardio"
                  ? finished
                    ? "Erledigt"
                    : `${ex.repLow}–${ex.repHigh} Min`
                  : `${done}/${work.length || it.sets}`}
              </span>
              {finished && (
                <Check size={14} className="shrink-0 text-status-in" aria-hidden />
              )}
            </Pressable>
          );
        })}
      </div>

      <Pressable
        onClick={() => {
          onClose();
          onEdit();
        }}
        className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-card bg-surface-2 py-3 text-sm font-medium text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
      >
        <Pencil size={14} /> Einheit umbauen
      </Pressable>
      <p className="mt-2 text-xs leading-relaxed text-faint">
        Tauschen, ergänzen, entfernen — deine geloggten Sätze bleiben erhalten.
      </p>
    </Sheet>
  );
}

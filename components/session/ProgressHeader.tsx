"use client";

import { HeartPulse, Plus, X } from "lucide-react";
import { Odometer } from "@/components/ui/Odometer";
import { Pressable } from "@/components/ui/pressable";
import type { KaderGruppe } from "@/lib/phasen/band";
import { useOffline } from "@/lib/use-offline";
import { cn } from "@/lib/utils";

/** Die ganze Fortschrittsanzeige öffnet die Übersicht. Das lässt auch bei
 * wenig Platz genügend Höhe für das Gewicht und die Wiederholungen. */
export function ProgressHeader({
  gruppen,
  currentIndex,
  remainMin,
  onExit,
  onOverview,
  onPuls,
  puls,
  onAdd,
}: {
  gruppen: KaderGruppe[];
  currentIndex: number;
  remainMin: number;
  onExit: () => void;
  onOverview: () => void;
  onPuls: () => void;
  puls: number | null;
  onAdd?: () => void;
}) {
  const offline = useOffline();
  return (
    <div className="flex items-center gap-2">
      <Pressable
        onClick={onExit}
        aria-label="Training beenden"
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-pill border-dick border-rand bg-surface-1 text-fg"
      >
        <X size={20} strokeWidth={2.5} />
      </Pressable>
      <Pressable
        onClick={onOverview}
        aria-label={`Einheit im Überblick, Übung ${currentIndex + 1} von ${gruppen.length}, etwa ${remainMin} Minuten`}
        className="flex min-h-12 min-w-0 flex-1 flex-col items-start justify-center rounded-xs px-1 text-left"
      >
        <span className="font-display text-sm font-extrabold tabular-nums text-fg min-[375px]:text-base">
          Übung {currentIndex + 1} von {gruppen.length}
        </span>
        <span className="flex items-center gap-1 text-xs font-semibold tabular-nums text-muted">
          ~<Odometer value={remainMin} /> Min
          {offline && <span role="status" className="text-4xs font-bold text-warnung">Offline</span>}
        </span>
        <span aria-hidden className="mt-1 flex w-full gap-0.5">
          {gruppen.map((g, i) => {
            const gesamt = g.kader.length || 1;
            const erledigt = g.kader.filter(k => k.status === "belichtet").length;
            return (
              <span key={g.itemId} className={cn(
                "relative h-2 min-w-0 flex-1 overflow-hidden rounded-pill border-rand bg-surface-1",
                i === currentIndex ? "border-2" : "border",
              )}>
                <span className="absolute inset-y-0 left-0 bg-accent"
                  style={{ width: `${Math.round((erledigt / gesamt) * 100)}%` }} />
              </span>
            );
          })}
        </span>
      </Pressable>
      <Pressable type="button" aria-label="Puls und Erholung" aria-haspopup="dialog" onClick={onPuls}
        className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-pill border-dick border-rand bg-surface-1 text-xs font-bold leading-tight tabular-nums text-accent-ink">
        <HeartPulse size={18} aria-hidden />
        {puls ?? "Puls"}
      </Pressable>
      {onAdd && (
        <Pressable type="button" aria-label="Übung hinzufügen" aria-haspopup="dialog" onClick={onAdd}
          className="flex min-h-12 min-w-12 shrink-0 items-center justify-center gap-1 rounded-pill border-dick border-rand bg-surface-1 px-2 font-display text-sm font-extrabold text-fg min-[390px]:px-3">
          <Plus size={20} aria-hidden /> <span className="hidden min-[360px]:inline">Übung</span>
        </Pressable>
      )}
    </div>
  );
}

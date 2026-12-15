"use client";

import { Plus, X } from "lucide-react";
import { Odometer } from "@/components/ui/Odometer";
import { Pressable } from "@/components/ui/pressable";
import type { KaderGruppe } from "@/lib/phasen/band";
import { useOffline } from "@/lib/use-offline";
import { cn } from "@/lib/utils";

/**
 * Kopf des Trainings „spotter“: runder Schließen-Knopf links, „Übung 2 von 6“
 * in der Mitte, Restzeit rechts; darunter ein dickes Segment je Übung (Pille
 * mit Tinte-Rand), erledigte Sätze füllen es blau. Die laufende Übung hat den
 * dicken Rand. Tipp auf die Segmente öffnet die Übersicht.
 *
 * Tippflächen: Schließen 44 × 44 px; die Übersicht ist zwar nur ein 12 px
 * hoher Balken, die Fläche zum Tippen reicht aber 44 px hoch (Polster oben und
 * unten). Vorher musste man den schmalen Balken treffen. Bei fehlendem Netz zeigt die App
 * „Offline“ neben der Restzeit. Die lokale Rückmeldung bleibt verfügbar.
 */
export function ProgressHeader({
  gruppen,
  currentIndex,
  remainMin,
  onExit,
  onOverview,
  onAdd,
}: {
  gruppen: KaderGruppe[];
  currentIndex: number;
  remainMin: number;
  onExit: () => void;
  onOverview: () => void;
  onAdd?: () => void;
}) {
  const offline = useOffline();
  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="shrink-0">
          <Pressable
            onClick={onExit}
            aria-label="Training beenden"
            className="flex h-11 w-11 items-center justify-center rounded-pill border-dick border-rand bg-surface-1 text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            <X size={18} strokeWidth={2.5} />
          </Pressable>
        </div>
        <div className="min-w-0 flex-1 pl-1">
          <p className="truncate font-display text-base font-extrabold tabular-nums text-fg">
            Übung {currentIndex + 1} von {gruppen.length}
          </p>
          <div className="flex items-center gap-2 text-sm font-semibold tabular-nums text-muted">
            {/* Rollt nur bei echten Wertwechseln — beim Mount steht er sofort. */}
            ~<Odometer value={remainMin} /> Min
            {offline && (
              <span role="status" className="text-4xs font-bold text-warnung">
                Offline
              </span>
            )}
          </div>
        </div>
        {onAdd && (
          <Pressable type="button" aria-label="Übung hinzufügen" aria-haspopup="dialog" onClick={onAdd}
            className="flex min-h-11 shrink-0 items-center gap-1 rounded-pill border-dick border-rand bg-surface-1 px-3 font-display text-sm font-extrabold text-fg">
            <Plus size={18} aria-hidden /> Übung
          </Pressable>
        )}
      </div>

      <Pressable
        onClick={onOverview}
        aria-label={`Einheit im Überblick, Übung ${currentIndex + 1} von ${gruppen.length}`}
        className="-mb-2 flex w-full gap-1.5 rounded-xs pb-5 pt-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
      >
        {gruppen.map((g, i) => {
          const gesamt = g.kader.length || 1;
          const erledigt = g.kader.filter((k) => k.status === "belichtet").length;
          return (
            <span
              key={g.itemId}
              aria-hidden
              className={cn(
                "relative h-3 min-w-0 flex-1 overflow-hidden rounded-pill border-rand bg-surface-1",
                i === currentIndex ? "border-dick" : "border-2",
              )}
            >
              <span
                className="absolute inset-y-0 left-0 bg-accent"
                style={{ width: `${Math.round((erledigt / gesamt) * 100)}%` }}
              />
            </span>
          );
        })}
      </Pressable>
    </div>
  );
}

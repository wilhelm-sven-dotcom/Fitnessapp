"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { BewegungsBild } from "@/components/bewegung/BewegungsBild";
import { useTraining } from "@/components/providers/TrainingProvider";
import { AtlasMark } from "@/components/trainer/AtlasMark";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import { startScale, type ActiveSessionState } from "@/lib/active-session";
import { effectiveProfile } from "@/lib/athlete";
import { ergaenzung, satzText } from "@/lib/atlas/ergaenzung";
import { hatBewegung } from "@/lib/bewegung";
import { pauseStufe } from "@/lib/progression";
import { MAX_ARBEITSSAETZE } from "@/lib/session-model";
import type { Exercise, ModellKey } from "@/lib/types";

export function ErgaenzungSheet({
  stand,
  ex,
  modell,
  onClose,
  onAdd,
}: {
  stand: ActiveSessionState;
  ex: Exercise;
  modell?: ModellKey;
  onClose: () => void;
  onAdd: (anzahl: number) => void;
}) {
  const { allLib, settings, body, lastPerf, daysAgo, weightStep, hantelStep, geschont, phase } =
    useTraining();
  const rat = ergaenzung(
    stand,
    ex,
    allLib,
    {
      lastPerf: id => lastPerf(id, modell),
      weightStep,
      hantelStep,
      profile: effectiveProfile(settings, body),
      pause: pauseStufe(daysAgo),
      scale: startScale(settings, stand.readiness),
    },
    geschont,
    phase.due || phase.returning,
  );
  const [wahl, setWahl] = useState<number | null>(null);
  const anzahl = rat.cardio ? 1 : (wahl ?? rat.anzahl);
  const anpassen = (delta: number) =>
    setWahl((n) => Math.max(1, Math.min(MAX_ARBEITSSAETZE, (n ?? rat.anzahl) + delta)));
  const menge = ex.repLow === ex.repHigh ? ex.repLow : ex.repLow + "–" + ex.repHigh;
  return (
    <Sheet
      open
      title="Übung hinzufügen"
      onClose={onClose}
      footer={
        <>
          <Button
            full
            disabled={!rat.erlaubt}
            onClick={() => onAdd(anzahl)}
            className="min-h-12 px-2"
          >
            Zum Training hinzufügen
          </Button>
          <Button full variant="ghost" onClick={onClose}>
            Abbrechen
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          {hatBewegung(ex.id) && (
            <div
              aria-hidden
              className="aspect-bild w-20 shrink-0 overflow-hidden rounded-kachel border border-line"
            >
              <BewegungsBild id={ex.id} klein steht />
            </div>
          )}
          <div className="min-w-0">
            <p className="break-words font-display text-lg font-extrabold leading-tight text-fg">
              {ex.name}
            </p>
            <p className="mt-1 text-sm text-muted">
              {menge} {ex.unit === "Sek" ? "Sekunden" : rat.cardio ? "Minuten" : "Wdh pro Satz"}
            </p>
          </div>
        </div>
        <section
          aria-label="ATLAS-Einschätzung"
          className="space-y-1.5 rounded-card border-dick border-rand bg-surface-2 p-3"
        >
          <h4 className="flex items-center gap-2 font-display font-extrabold text-accent-ink">
            <AtlasMark size={17} /> ATLAS{" "}
            {rat.erlaubt ? (rat.cardio ? "empfiehlt 1 Block" : "empfiehlt " + satzText(rat.anzahl)) : "· Schonung"}
          </h4>
          <p className="text-sm font-bold leading-snug text-fg">{rat.grund}</p>
          {rat.tipp && <p className="break-words text-sm leading-snug text-fg">{rat.tipp}</p>}
        </section>
        {rat.erlaubt && !rat.cardio && (
          <div
            role="group"
            aria-label="Arbeitssätze"
            className="flex items-center justify-between gap-2"
          >
            <Button
              className="h-12 w-12 shrink-0 p-0"
              variant="secondary"
              aria-label="Einen Arbeitssatz weniger"
              disabled={anzahl <= 1}
              onClick={() => anpassen(-1)}
            >
              <Minus aria-hidden size={22} />
            </Button>
            <span
              role="status"
              className="font-display text-xl font-extrabold tabular-nums text-fg"
            >
              {satzText(anzahl)}
            </span>
            <Button
              className="h-12 w-12 shrink-0 p-0"
              variant="secondary"
              aria-label="Einen Arbeitssatz mehr"
              disabled={anzahl >= MAX_ARBEITSSAETZE}
              onClick={() => anpassen(1)}
            >
              <Plus aria-hidden size={22} />
            </Button>
          </div>
        )}
        {rat.erlaubt && (
          <p className="text-center text-sm text-muted">Kommt ans Ende deines Trainings.</p>
        )}
      </div>
    </Sheet>
  );
}

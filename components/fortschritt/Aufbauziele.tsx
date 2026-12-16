"use client";

import { Check, Pencil, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { effectiveProfile, MAX_FOKUSMUSKELN } from "@/lib/athlete";
import { fmtGewicht } from "@/lib/format";
import { passtZurSchonung, reqOk } from "@/lib/progression";
import type { Muscle } from "@/lib/types";
import { cn } from "@/lib/utils";
import { muscleOf, MUSCLE_LABEL, MUSCLE_ORDER, volumeTargetFor, weeklyMuscleVolume } from "@/lib/volume";
import { weekStartMon } from "@/lib/zeit";

const tag = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" });

/** Die Profilwahl steuert bereits ATLAS und den Offlineplan. Eine gemeinsame
 * Quelle verhindert abweichende Prioritäten in den beiden Ansichten. */
export function Aufbauziele() {
  const {
    settings, setAthleteProfile, muscleVolumes, weekTarget, log, allLib, phase,
    geschont, has, disabledExercises, backSafeActive,
  } = useTraining();
  const profil = effectiveProfile(settings);
  const fokus = profil.fokusMuskeln ?? [];
  const [wahl, setWahl] = useState<Muscle[] | null>(null);
  const wochen = useMemo(() => {
    if (!fokus.length) return [];
    const heute = new Date();
    return [3, 2, 1, 0].map(abstand => {
      const mo = weekStartMon(heute);
      mo.setDate(mo.getDate() - 7 * abstand);
      const so = new Date(mo);
      so.setDate(so.getDate() + 7);
      so.setMilliseconds(-1);
      return {
        label: abstand ? tag.format(mo) : "Jetzt",
        werte: abstand ? weeklyMuscleVolume(log, allLib, so) : muscleVolumes,
      };
    });
  }, [fokus.length, muscleVolumes, allLib, log]);

  const status = (m: Muscle) => {
    const stand = muscleVolumes.find(v => v.muscle === m);
    if (geschont.includes(m) || phase.due || phase.returning || phase.phase === "entlastung")
      return "Erholung geht vor. Du brauchst keine Sätze nachzuholen.";
    if (stand?.status === "over") return "Hoher Umfang. Prüfe deine Erholung.";
    if (stand?.status === "in") return "Wochenziel erreicht.";
    if (!allLib.some(e => e.pattern !== "cardio" && muscleOf(e).primary === m &&
      !disabledExercises.includes(e.id) && reqOk(e, has) &&
      passtZurSchonung(e, { backSafe: backSafeActive, injuries: profil.injuries })))
      return "Für diese Muskelgruppe ist zurzeit keine passende direkte Übung verfügbar.";
    return "ATLAS bevorzugt diesen Muskel, sobald er erholt ist.";
  };

  return (
    <Card role="region" aria-label="Deine Aufbauziele">
      <h3 className="font-display text-lg font-extrabold text-fg">Deine Aufbauziele</h3>
      <p className="mt-1 text-sm leading-snug text-muted">
        {fokus.length ? "Gewichtete Sätze je Woche. Das Ziel folgt deinem Trainingsrhythmus." :
          "Wähle bis zu zwei Muskelgruppen, die ATLAS bei der Planung bevorzugen soll."}
      </p>
      {fokus.map(m => {
        const jetzt = muscleVolumes.find(v => v.muscle === m);
        const ziel = volumeTargetFor(m, weekTarget).min;
        return (
          <section aria-label={`Aufbauziel ${MUSCLE_LABEL[m]}`} key={m} className="mt-3 border-t border-line-card pt-3">
            <h4 className="flex flex-wrap justify-between gap-1 font-bold text-fg">
              <span>{MUSCLE_LABEL[m]}</span>
              <span className="tabular-nums">{fmtGewicht(jetzt?.sets ?? 0)} von {ziel} Sätzen</span>
            </h4>
            <div className="my-2 grid grid-cols-4 gap-1">
              {wochen.map(({ label, werte }) => {
                const wert = werte.find(v => v.muscle === m);
                const n = wert?.sets ?? 0;
                const z = wert?.ziel?.min ?? ziel;
                return (
                  <div key={label} className="text-center text-xs tabular-nums text-muted">
                    {label}
                    <div className="my-1 h-2 overflow-hidden rounded-pill bg-surface-2" aria-hidden>
                      <div className="h-full bg-accent" style={{ width: Math.min(100, n * 100 / z) + "%" }} />
                    </div>
                    <b className="text-fg">{fmtGewicht(n)} / {z}</b>
                  </div>
                );
              })}
            </div>
            <p className="text-sm leading-snug text-fg">{status(m)}</p>
          </section>
        );
      })}
      <Button full variant="secondary" className="mt-3" aria-haspopup="dialog" onClick={() => setWahl(fokus)}>
        {fokus.length ? <Pencil size={16} aria-hidden /> : <Plus size={16} aria-hidden />}
        {fokus.length ? "Aufbauziele ändern" : "Aufbauziele wählen"}
      </Button>
      <Sheet open={wahl !== null} onClose={() => setWahl(null)} title="Deine Aufbauziele"
        footer={<Button full onClick={() => {
          if (wahl) setAthleteProfile({ fokusMuskeln: wahl });
          setWahl(null);
        }}>{wahl?.length ? "Aufbauziele speichern" : "Ausgewogen trainieren"}</Button>}>
        {wahl && (
          <>
            <p className="text-sm leading-relaxed text-fg">
              Wähle bis zu zwei Schwerpunkte für deinen nächsten Plan. Sie gelten auch in deinem Profil.
              Tippe zum Abwählen erneut auf den Muskel.
            </p>
            <p className="my-3 text-sm text-muted">
              Dein Wochenziel richtet sich nach deinen Krafttagen. Direkte Sätze zählen ganz, mitbeteiligte Muskeln zur Hälfte.
              Erholung und Schonung haben Vorrang.
            </p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Schwerpunkte">
              {MUSCLE_ORDER.map(m => {
                const an = wahl.includes(m);
                return (
                  <Pressable key={m} type="button" aria-label={MUSCLE_LABEL[m]} aria-pressed={an}
                    disabled={!an && wahl.length >= MAX_FOKUSMUSKELN}
                    onClick={() => setWahl(an ? wahl.filter(x => x !== m) : [...wahl, m])}
                    className={cn("min-h-14 rounded-inner border-dick border-rand px-2 py-2 text-left text-sm disabled:border-line disabled:text-muted",
                      an ? "bg-strong text-on-strong" : "bg-surface-1 text-fg")}>
                    <span className="flex items-center justify-between gap-1 font-bold">
                      <span className="min-w-0 break-words">{MUSCLE_LABEL[m]}</span>
                      {an && <Check size={16} className="shrink-0" aria-hidden />}
                    </span>
                    <span>{volumeTargetFor(m, weekTarget).min} Sätze/Woche</span>
                  </Pressable>
                );
              })}
            </div>
          </>
        )}
      </Sheet>
    </Card>
  );
}

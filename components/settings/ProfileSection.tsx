"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { ChipToggle } from "@/components/ui/ChipToggle";
import { Kicker } from "@/components/ui/Kicker";
import { Pressable } from "@/components/ui/pressable";
import { Segment } from "@/components/ui/Segment";
import { effectiveProfile, INJURY_LABEL, MAX_FOKUSMUSKELN } from "@/lib/athlete";
import type { Experience, InjuryArea, TrainingGoal } from "@/lib/types";
import { cn } from "@/lib/utils";
import { MUSCLE_LABEL, MUSCLE_ORDER } from "@/lib/volume";

const SEX: { v: "m" | "w" | "divers"; label: string }[] = [
  { v: "m", label: "Mann" },
  { v: "w", label: "Frau" },
  { v: "divers", label: "Divers" },
];
const EXP: { v: Experience; label: string }[] = [
  { v: "anfänger", label: "Anfänger" },
  { v: "fortgeschritten", label: "Mittel" },
  { v: "erfahren", label: "Erfahren" },
];
const GOALS: { v: TrainingGoal; label: string }[] = [
  { v: "aufbau", label: "Muskelaufbau" },
  { v: "optik", label: "Optik" },
  { v: "kraft", label: "Kraft" },
];
const INJURIES: InjuryArea[] = ["rücken", "knie", "schulter", "ellbogen", "handgelenk"];

const zahlFeld =
  "min-h-11 w-24 rounded-pill border border-line bg-transparent px-3 py-2 text-center font-mono text-base tabular-nums text-fg placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus";

/** Editable athlete profile — drives the coach/builder prompts and the engine. */
export function ProfileSection() {
  const { settings, setAthleteProfile, body } = useTraining();
  const p = settings.athleteProfile ?? {};
  const eff = effectiveProfile(settings, body);
  const [fokusOffen, setFokusOffen] = useState(false);
  const fokusId = useId();
  const fokus = eff.fokusMuskeln ?? [];
  const voll = fokus.length >= MAX_FOKUSMUSKELN;

  const toggle = <T,>(arr: T[], v: T): T[] =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

  return (
    <section className="mb-4 rounded-card border-dick border-rand bg-surface-1 p-5">
      <Kicker as="h2" className="mb-1">
        Profil · über mich
      </Kicker>
      <p className="mb-4 text-xs leading-relaxed text-muted">
        Je mehr du angibst, desto genauer plant ATLAS für dich. Leere
        Felder nutzen sinnvolle Standardwerte.
      </p>

      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">Geschlecht</p>
          <Segment
            label="Geschlecht"
            options={SEX.map((s) => ({ value: s.v, label: s.label }))}
            value={p.sex}
            onChange={(v) => setAthleteProfile({ sex: v })}
          />
        </div>

        <div className="space-y-2">
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted">Alter</span>
            <input
              type="number"
              inputMode="numeric"
              value={p.age ?? ""}
              placeholder="Jahre"
              onChange={(e) =>
                setAthleteProfile({ age: e.target.value ? Number(e.target.value) : undefined })
              }
              className={zahlFeld}
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-sm text-muted">Größe (cm)</span>
            <input
              type="number"
              inputMode="numeric"
              value={p.heightCm ?? ""}
              placeholder={String(eff.heightCm)}
              onChange={(e) =>
                setAthleteProfile({ heightCm: e.target.value ? Number(e.target.value) : undefined })
              }
              className={zahlFeld}
            />
          </label>
          <p className="text-xs leading-relaxed text-muted">
            Gewicht kommt aus deinen Körperdaten ({eff.bodyweightKg} kg) — erfassen
            unter Fortschritt → Körper.
          </p>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">Trainingserfahrung</p>
          <Segment
            label="Trainingserfahrung"
            options={EXP.map((x) => ({ value: x.v, label: x.label }))}
            value={p.experience ?? eff.experience}
            onChange={(v) => setAthleteProfile({ experience: v })}
          />
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">Ziel</p>
          <div className="flex flex-wrap gap-2">
            {GOALS.map((g) => {
              const cur = p.goals ?? eff.goals;
              return (
                <ChipToggle
                  key={g.v}
                  onClick={() => setAthleteProfile({ goals: toggle(cur, g.v) })}
                  active={cur.includes(g.v)}
                >
                  {g.label}
                </ChipToggle>
              );
            })}
          </div>
        </div>

        <div className="rounded-inner border border-line">
          <Pressable
            type="button"
            className="flex min-h-11 w-full items-center gap-2 rounded-inner px-3 py-2 text-left"
            aria-expanded={fokusOffen}
            aria-controls={fokusId}
            onClick={() => setFokusOffen((offen) => !offen)}
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-fg">Muskeln im Fokus</span>
              <span className="block text-sm text-muted">
                {fokus.length ? fokus.map((m) => MUSCLE_LABEL[m]).join(" und ") : "Ausgewogen"}
              </span>
            </span>
            <ChevronDown size={18} aria-hidden className={cn("shrink-0", fokusOffen && "rotate-180")} />
          </Pressable>
          <div id={fokusId} hidden={!fokusOffen} className="px-3 pb-3">
            <p className="mb-2 text-sm leading-snug text-muted">
              Wähle bis zu zwei Muskelgruppen. Ab der nächsten Planung werden sie bevorzugt,
              wenn sie erholt sind und du passende Geräte hast.
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Fokusmuskeln">
              {MUSCLE_ORDER.map((m) => {
                const aktiv = fokus.includes(m);
                return (
                  <Pressable
                    key={m}
                    type="button"
                    aria-pressed={aktiv}
                    disabled={voll && !aktiv}
                    onClick={() => setAthleteProfile({ fokusMuskeln: toggle(fokus, m) })}
                    className={cn(
                      "min-h-11 rounded-pill border-dick border-rand px-3 py-1.5 font-display text-sm font-extrabold disabled:border-line disabled:text-muted",
                      aktiv ? "bg-strong text-on-strong" : "bg-surface-1 text-fg",
                    )}
                  >
                    {MUSCLE_LABEL[m]}
                  </Pressable>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted" role="status">
              {fokus.length} von {MAX_FOKUSMUSKELN} gewählt.
              {fokus.length > 0 && " Zum Abwählen erneut antippen."}
            </p>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-fg">Schonen / Verletzungen</p>
          <div className="flex flex-wrap gap-2">
            {INJURIES.map((i) => {
              const cur = p.injuries ?? eff.injuries;
              return (
                <ChipToggle
                  key={i}
                  onClick={() => setAthleteProfile({ injuries: toggle(cur, i) })}
                  active={cur.includes(i)}
                >
                  {INJURY_LABEL[i]}
                </ChipToggle>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

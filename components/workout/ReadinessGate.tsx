"use client";

import { Bike, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { MuskelErholung } from "@/components/home/MuskelErholung";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Segment } from "@/components/ui/Segment";
import { Sheet } from "@/components/ui/sheet";
import { Toggle } from "@/components/ui/Toggle";
import { HealthImport } from "@/components/workout/HealthImport";
import { JumpCheck } from "@/components/workout/JumpCheck";
import { jumpBaseline } from "@/lib/jump";
import { band, lastReadiness, readinessScore, tagesformText } from "@/lib/readiness";
import { todayKey } from "@/lib/session-model";
import { schoneMuskeln } from "@/lib/tagesplan";
import type { Readiness } from "@/lib/types";

type Angaben = Omit<Readiness, "score">;

const ROWS = [
  { key: "sleep", label: "Schlaf" },
  { key: "energy", label: "Energie" },
  { key: "back", label: "Rücken" },
] as const;
const OPTS = [
  { value: 1, label: "schlecht" },
  { value: 2, label: "ok" },
  { value: 3, label: "gut" },
] as const;
const KATER = [
  { value: 0, label: "keiner" },
  { value: 1, label: "leicht" },
  { value: 2, label: "stark" },
] as const;

function auswahl(r: Readiness | null): Angaben {
  return {
    sleep: r?.sleep ?? 2,
    energy: r?.energy ?? 2,
    back: r?.back ?? 2,
    soreness: r?.soreness === 1 || r?.soreness === 2 ? r.soreness : 0,
  };
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (r: Readiness, spareBack: boolean) => void;
  vorab?: boolean;
}

/** Dieselbe Vorschau für Heute und den direkten Trainingsstart. Gestern
 * bestätigte Angaben werden nur auf ausdrücklichen Wunsch erneut benutzt. */
export function ReadinessGate(props: Props) {
  return props.open ? <Tagesform key={todayKey()} {...props} /> : null;
}

function Tagesform({ onClose, onSubmit, vorab }: Props) {
  const {
    cardioAdvice,
    jumps,
    addJump,
    backSpareToday,
    lastBackRed,
    log,
    todayReadiness,
    erholung,
    setErholungsWahl,
    phase,
    todaySession,
    allLib,
  } = useTraining();
  const zuletzt = useMemo(() => lastReadiness(log), [log]);
  const [vals, setVals] = useState<Angaben>(() => auswahl(todayReadiness));
  const [spareOverride, setSpareOverride] = useState<boolean | null>(null);
  const spareBack = spareOverride ?? (backSpareToday || vals.back === 1);
  const [hinweis, setHinweis] = useState("");
  const geplant = useMemo(
    () => todaySession && schoneMuskeln(todaySession, allLib, erholung.schonen),
    [todaySession, allLib, erholung.schonen],
  );
  const leer = geplant?.items.length === 0;
  const form: Readiness = {
    ...vals,
    score: readinessScore(vals),
  };
  const effekt = leer
    ? "Keine Übungen übrig. Ändere die Muskelauswahl oder passe deinen Plan unter „Heute“ an."
    : phase.phase === "entlastung"
      ? "Die leichtere Entlastungswoche bleibt aktiv."
      : todaySession?.variant === "exam"
        ? (band(form.score) === "low" || spareBack || lastBackRed || phase.due || phase.returning
            ? "Heute entfällt der schwere Testsatz. Trainiere nur schmerzfrei."
            : "Die Sätze des Krafttests bleiben gleich. Verschiebe den Test bei Beschwerden.")
        : band(form.score) === "low"
          ? "Etwas weniger Gewicht und ab drei Arbeitssätzen einen Satz weniger."
          : band(form.score) === "high"
            ? (phase.due || phase.returning || spareBack || lastBackRed
                ? "Es bleibt heute beim geplanten Umfang."
                : "Der Trainer kann mehr Sätze einplanen. Du kannst im Training selbst einen Satz ergänzen.")
            : "Die Satzzahl bleibt wie geplant.";

  function aendere(neu: Partial<Angaben>, text = "") {
    if (neu.back === 1) setSpareOverride(true);
    else if (neu.back != null && vals.back === 1) setSpareOverride(null);
    setVals((v) => ({ ...v, ...neu }));
    setHinweis(text);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Tagesform"
      footer={
        <div className="space-y-2">
          <p role="status" className="text-sm leading-snug text-muted">
            <strong className="text-fg">{tagesformText(form)}</strong> {effekt}
          </p>
          <Button full disabled={!vorab && leer} onClick={() => onSubmit(form, spareBack)}>
            {vorab ? "Tagesform übernehmen" : "Weiter zum Aufwärmen"}
          </Button>
          <Button variant="ghost" full onClick={onClose}>
            {vorab ? "Abbrechen" : leer ? "Zurück zu Heute" : "Überspringen"}
          </Button>
        </div>
      }
    >
      <div className="space-y-2.5">
        {ROWS.map((row) => (
          <div key={row.key}>
            <p className="mb-1 text-sm font-semibold text-fg">{row.label}</p>
            <Segment
              label={row.label}
              options={OPTS}
              value={vals[row.key]}
              onChange={(v) => aendere({ [row.key]: v })}
            />
          </div>
        ))}
        <div>
          <p className="mb-1 text-sm font-semibold text-fg">Muskelkater</p>
          <Segment
            label="Muskelkater"
            options={KATER}
            value={vals.soreness}
            onChange={(soreness) => aendere({ soreness })}
          />
        </div>
        {vals.soreness || erholung.schonen.length ? (
          <div>
            <p className="mb-2 text-sm text-muted">
              Markiere gezielt die Muskeln, die heute pausieren sollen. Die Auswahl gilt sofort für
              deinen heutigen Plan.
            </p>
            <MuskelErholung erholung={erholung} onChange={setErholungsWahl} />
          </div>
        ) : null}
        {lastBackRed ? (
          <p className="flex items-center gap-1.5 text-sm text-warnung">
            <ShieldAlert size={14} aria-hidden /> Rückenschonung aktiv, letzte Einheit „rot“
          </p>
        ) : (
          <Toggle
            checked={spareBack}
            onChange={setSpareOverride}
            label="Rücken heute schonen"
            hint={spareBack ? "Belastende Übungen werden beim Start ausgetauscht." : undefined}
          />
        )}
      </div>

      {cardioAdvice.level !== "none" && (
        <div className="my-3 flex items-start gap-2 rounded-inner bg-surface-2 p-3">
          <Bike size={16} className="mt-0.5 shrink-0 text-fg" aria-hidden />
          <p className="text-sm leading-relaxed text-muted">{cardioAdvice.body}</p>
        </div>
      )}
      <div className="mt-2 divide-y divide-line border-t border-line">
        {hinweis && (
          <p role="status" className="py-2 text-sm font-semibold text-fg">
            {hinweis}
          </p>
        )}
        <HealthImport
          onWahl={(werte) => aendere(werte, "Vorschlag ausgewählt. Prüfe die Angaben oben.")}
        />
        {zuletzt && !todayReadiness && (
          <Button
            type="button"
            variant="ghost"
            className="px-0 text-sm text-accent-ink"
            onClick={() =>
              aendere(auswahl(zuletzt), "Wie zuletzt. Tippe auf die Werte, die heute anders sind.")
            }
          >
            Wie beim letzten Check-in
          </Button>
        )}
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent-ink">
            Energie per Sprungtest einschätzen
          </summary>
          <JumpCheck
            baseline={jumpBaseline(jumps)}
            onResult={(heightCm, jb) => {
              addJump(heightCm);
              if (jb)
                aendere(
                  { energy: jb === "low" ? 1 : jb === "high" ? 3 : 2 },
                  "Energie aus Sprungtest übernommen. Du kannst sie oben ändern.",
                );
            }}
          />
        </details>
      </div>
    </Sheet>
  );
}

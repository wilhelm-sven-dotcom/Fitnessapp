"use client";

import { useMemo } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Card } from "@/components/ui/Card";
import { muskeltrends, type Muskeltrend } from "@/lib/kraftziel";
import { availableExercises } from "@/lib/today-session";
import { MUSCLE_LABEL } from "@/lib/volume";

const titel = {
  rueckgang: "Zuletzt weniger geschafft",
  stabil: "Leistung gleich geblieben",
  plus: "Fortschritt bestätigt",
};

function Vergleich({ werte }: { werte: Muskeltrend[] }) {
  const ms = [...new Set(werte.map((w) => w.muskel))];
  return (
    <ul className="space-y-3">
      {ms.map((muskel) => {
        const gruppe = werte.filter((w) => w.muskel === muskel);
        return (
          <li key={muskel} className="rounded-inner bg-surface-2 p-3">
            <h4 className="font-bold text-fg">{MUSCLE_LABEL[muskel]}</h4>
            {gruppe.map((wert) => (
              <div className="mt-1 text-sm" key={wert.name}>
                <p className="font-semibold text-fg">
                  {wert.name} · {wert.tage} Tage
                </p>
                <p className="tabular-nums text-muted">
                  {wert.start}
                  {wert.trend !== "stabil" && <> → {wert.ende}</>}
                </p>
                <p className="font-semibold text-accent-ink">{titel[wert.trend]}</p>
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

export function Muskeltrends() {
  const { log, allLib, disabledExercises, has, activeGym } = useTraining();
  const ortId = activeGym?.id;
  const trends = useMemo(
    () => muskeltrends(log, ortId ?? "", availableExercises(allLib, has, disabledExercises)),
    [log, ortId, allLib, disabledExercises, has],
  );
  if (!activeGym) return null;

  // Je ein Beispiel zum Prüfen und für bestätigten Fortschritt zuerst.
  const plus = trends.find((t) => t.trend === "plus");
  const auswahl = [trends[0]];
  if (plus && plus !== trends[0]) auswahl.push(plus);
  const rest = trends.filter((t) => !auswahl.includes(t));
  return (
    <Card>
      <h3 className="font-display text-lg font-extrabold text-fg">Entwicklung je Muskelgruppe</h3>
      <p className="mb-3 text-sm text-muted">{activeGym.name} · Letzte 8 Wochen</p>
      {trends.length ? (
        <>
          <Vergleich werte={auswahl} />
          {rest.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold text-fg">
                Weitere Übungen ({rest.length})
              </summary>
              <Vergleich werte={rest} />
            </details>
          )}
          <p className="mt-2 text-sm text-fg">
            {trends[0].trend === "rueckgang"
              ? "Prüfe bei der ersten Übung, ob du ausgeruht warst und dieselbe Geräteeinstellung genutzt hast. Behalte noch etwas Reserve."
              : trends[0].trend === "stabil"
                ? "Bei gleichbleibender Leistung helfen vergleichbare Pausen und Angaben zur Reserve, den Trainingsreiz einzuschätzen."
                : "Du hast die Steigerung an zwei Tagen bestätigt. Halte die Ausführung weiter gleich."}
          </p>
        </>
      ) : (
        <p className="text-sm text-fg">
          Noch kein eindeutiger Trend. Dafür brauche ich mindestens vier vergleichbare Tage pro
          Übung über zwei Wochen.
        </p>
      )}
      <details>
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-bold text-fg">
          Was wird verglichen?
        </summary>
        <p className="text-sm text-muted">
          Ich vergleiche den ersten Arbeitssatz derselben Übung an den ersten beiden und letzten
          beiden Tagen. Gewicht, Wiederholungen und die eingetragene Reserve müssen zusammenpassen.
          Uneindeutige Entwicklungen blende ich aus.
        </p>
        <p className="mt-1 text-sm text-muted">
          Die Zuordnung zum Hauptmuskel zeigt, wo deine Kraftleistungen steigen oder stagnieren.
          Muskelwachstum lässt sich daraus allein nicht ablesen.
        </p>
      </details>
    </Card>
  );
}

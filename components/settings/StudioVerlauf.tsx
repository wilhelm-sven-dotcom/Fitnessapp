import { useMemo } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { satzAnzahl, studioVerlauf } from "@/lib/lf-uebernahme";
import { katalogNr, modelleFuer } from "@/lib/life-fitness";
import type { GymProfile } from "@/lib/types";

export function StudioVerlauf({ ort }: { ort: GymProfile }) {
  const { log } = useTraining();
  const { gleich, uebernommen, ohne } = useMemo(() => studioVerlauf(log, ort), [log, ort]);
  if (!gleich.length && !uebernommen.length && !ohne.length) return null;
  const n = satzAnzahl(gleich) + satzAnzahl(uebernommen);
  const zuordnungen = new Map([...gleich, ...uebernommen].map((e) => [e.von.id, e]));
  return (
    <details className="mb-3 rounded-inner bg-surface-2 px-3 text-sm text-fg">
      <summary className="min-h-11 cursor-pointer py-3 font-bold">
        Deine bisherigen Sätze · {n} zugeordnet
      </summary>
      <div className="space-y-2 pb-3">
        <p>Hier siehst du die Arbeitssätze aus deinem Verlauf. Jeder Satz zählt einmal.</p>
        {[...zuordnungen.values()].map(({ von, ziel }) => {
          if (!ziel) return null;
          const modell = modelleFuer(ziel, ort.equip)[0];
          const anzahl = satzAnzahl(
            (von.id === ziel.id ? gleich : uebernommen).filter((e) => e.von.id === von.id),
          );
          return (
            <div key={von.id} className="border-t border-line pt-2">
              <b>
                {modell && katalogNr(modell) + " · "}
                {ziel.name}
              </b>
              <p className="text-muted">
                {anzahl} {anzahl === 1 ? "Satz" : "Sätze"}
                {von.id !== ziel.id && " von „" + von.name + "“ zum Vergleich"}
              </p>
            </div>
          );
        })}
        {!!uebernommen.length && (
          <p>
            Bei anderer Mechanik siehst du die alten Gewichte unter Katalog → Übung → Verlauf. Wähle
            die Last am neuen Gerät zunächst vorsichtig.
          </p>
        )}
        {!!ohne.length && (
          <p className="text-muted">
            Ohne passendes Modell bleiben diese Übungen im Logbuch ·{" "}
            {[...new Set(ohne.map((e) => e.von.name))].join(", ")}
          </p>
        )}
      </div>
    </details>
  );
}

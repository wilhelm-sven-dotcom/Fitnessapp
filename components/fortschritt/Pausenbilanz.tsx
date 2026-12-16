"use client";

import { useMemo } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Card } from "@/components/ui/Card";
import { gewichtsBilanzen } from "@/lib/atlas/gewichtstipps";
import { fmtGewicht } from "@/lib/format";
import { pausenBilanzen } from "@/lib/lernpausen";

const zahl = (n: number) => n.toLocaleString("de-DE", { maximumFractionDigits: 1 });

export function Pausenbilanz() {
  const { log, allLib, activeGym, exerciseNotes } = useTraining();
  const daten = useMemo(() => pausenBilanzen(log, allLib, activeGym, exerciseNotes),
    [log, allLib, activeGym, exerciseNotes]);
  const gewichte = useMemo(() => gewichtsBilanzen(log, allLib, activeGym, exerciseNotes),
    [log, allLib, activeGym, exerciseNotes]);
  if (!activeGym) return null;
  const ergebnisse = gewichte.map(({ key, name, t, erfolge, tage }) => (
    <div key={key} className="mt-2 rounded-inner bg-surface-2 p-3 text-sm text-fg">
      <p className="font-bold">{name} · Satz {t.satz}</p>
      <p className="my-1 text-base font-semibold tabular-nums">
        {t.von === t.auf ? "Gehalten bei " : fmtGewicht(t.von) + " → "}{fmtGewicht(t.auf)} kg
      </p>
      <p>Mindestens {t.min} Wdh. mit Reserve in {erfolge} von {tage.length} {tage.length === 1 ? "Satz" : "Sätzen"}.</p>
    </div>
  ));
  return (
    <Card>
      <h3 className="font-display text-lg font-extrabold text-fg">ATLAS · Was funktioniert?</h3>
      <h4 className="mt-3 font-semibold text-fg">Deine Gewichte · 6 Wochen</h4>
      {ergebnisse.length ? ergebnisse.slice(0, 2) : (
        <p className="mt-1 text-sm text-muted">
          Wenn du einen Gewichtsvorschlag annimmst und beim Folgesatz deine Reserve einträgst,
          siehst du hier, wie oft du dein Ziel erreicht hast.
        </p>
      )}
      {ergebnisse.length > 2 && (
        <details className="mt-2">
          <summary className="cursor-pointer py-2 text-sm font-semibold text-fg">
            Weitere Vergleiche ({ergebnisse.length - 2})
          </summary>
          {ergebnisse.slice(2)}
        </details>
      )}
      {ergebnisse.length > 0 && (
        <p className="mt-2 text-sm text-muted">
          Wenn du nach derselben Steigerung zweimal hintereinander dein Ziel mit Reserve verfehlst,
          schlägt ATLAS bei ähnlicher Leistung vorerst vor, das Gewicht zu halten.
        </p>
      )}
      <h4 className="mt-4 font-semibold text-fg">Deine Satzpausen</h4>
      {!daten.length && (
        <p className="mt-1 text-sm text-muted">
          Für {activeGym.name} liegt noch kein Pausentest vor. Tippe am Ende der Pause auf „Pause beenden“
          und trage deine Reserve ein. Ab sechs vergleichbaren Trainingstagen kann ATLAS längere Pausen testen.
        </p>
      )}
      {daten.map(({ key, name, satz, vergleich, anzahl, status, basis, plus }) => (
        <div key={key} className="mt-3 rounded-inner bg-surface-2 p-3 text-sm text-fg">
          <p className="font-bold">{name} · vor Satz {satz}</p>
          {vergleich ? (
            <>
              <div className="my-2 grid grid-cols-2 gap-3 tabular-nums">
                {[vergleich.kurz, vergleich.lang].map(m => (
                  <div key={m.sek}>
                    <p className="text-muted">Ø {m.sek} s Pause</p>
                    <p className="text-base font-bold">Ø {zahl(m.wdh)} Wdh.</p>
                  </div>
                ))}
              </div>
              <p>{anzahl === 1 ? "Ein Vergleich" : anzahl + " Vergleiche"} · Im Folgesatz{" "}
                {vergleich.lang.wdh === vergleich.kurz.wdh ? "gleich viele Wdh." :
                  zahl(Math.abs(vergleich.lang.wdh - vergleich.kurz.wdh)) + " Wdh. " +
                  (vergleich.lang.wdh > vergleich.kurz.wdh ? "mehr" : "weniger")}
              </p>
            </>
          ) : <p className="mt-1 text-muted">Ein vergleichbarer Tag mit Standardpause fehlt.</p>}
          <p className="mt-2 font-semibold text-accent-ink">
            {status === "Standard" ? "Zurück zur Standardpause" : status}
            {" · "}{status === "Standard" ? basis : basis + plus} s
          </p>
        </div>
      ))}
      {daten.length > 0 && (
        <details className="mt-2 text-sm leading-snug text-muted">
          <summary className="cursor-pointer py-2 font-semibold text-fg">Wie vergleicht ATLAS?</summary>
          ATLAS vergleicht in {activeGym.name} bis zu drei eingehaltene Empfehlungen mit deiner
          üblichen Pause bei gleicher Last, Übung und Satzposition. Die Zahlen zeigen einen
          Zusammenhang. Auch Tagesform und Reserve spielen eine Rolle. Wenn du zweimal mehr
          Wiederholungen halten konntest, ohne mehr ans Limit zu gehen, bleibt die längere Pause.
          Bei Leistungsabfall, zwei ergebnislosen Versuchen oder zu wenigen Daten gilt wieder der Standard.
        </details>
      )}
    </Card>
  );
}

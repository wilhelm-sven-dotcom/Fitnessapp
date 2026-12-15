"use client";

import { ChevronRight, Target, Trophy } from "lucide-react";
import { useMemo, useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { TrendChart } from "@/components/progress/TrendChart";
import { stufeFuerUebung } from "@/lib/active-session";
import { kurzhantelAnzahl } from "@/lib/equipment";
import { fmtDateShort, fmtGewicht, fmtSatz } from "@/lib/format";
import {
  aufStufe,
  gespeicherteZiele,
  kraftreihen,
  meilensteine,
  zielstand,
  zielUebung,
  type Krafttag,
} from "@/lib/kraftziel";
import { availableExercises } from "@/lib/today-session";
import type { Exercise, Kraftziel } from "@/lib/types";

const feld =
  "block w-full min-w-0 min-h-11 rounded-inner border-dick border-rand bg-surface-1 px-3 text-base font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fokus";
const beschreibung = "block min-w-0 text-sm font-bold text-fg";

function Zielangaben({
  ex,
  tage,
  ziel,
  speichern,
}: {
  ex: Exercise;
  tage: Krafttag[];
  ziel?: Kraftziel;
  speichern: (wert: Pick<Kraftziel, "kg" | "wdh"> | null) => void;
}) {
  const { phase, weightStep, hantelStep } = useTraining();
  const schritt = stufeFuerUebung(ex, { weightStep, hantelStep });
  const [last, setLast] = useState(ziel ? fmtGewicht(ziel.kg) : "");
  const [reps, setReps] = useState(String(ziel?.wdh ?? ex.repLow));
  const kg = /^\d+([.,]\d{1,2})?$/.test(last) ? Number(last.replace(",", ".")) : NaN;
  const wdh = /^\d+$/.test(reps) ? Number(reps) : NaN;
  const wdhOk = Number.isSafeInteger(wdh) && wdh > 0;
  const kgOk = aufStufe(kg, schritt);
  const stand = zielstand(tage, { kg, wdh }, schritt, phase);
  const best = stand.marken[stand.marken.length - 1];
  const naechsteStufe = (Math.floor((best?.kg ?? 0) / schritt + 1e-6) + 1) * schritt;
  const vorschlag = kg > 0 && !kgOk ? Math.ceil(kg / schritt) * schritt : naechsteStufe;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <label className={beschreibung}>
          Zielgewicht (kg)
          <input
            className={feld}
            inputMode="decimal"
            value={last}
            onChange={(e) => setLast(e.target.value.trim())}
            placeholder={best ? fmtGewicht(naechsteStufe) : "kg"}
            aria-invalid={!!last && !kgOk}
            aria-describedby="stufe-hinweis"
          />
        </label>
        <label className={beschreibung}>
          Wiederholungen
          <input
            className={feld}
            inputMode="numeric"
            value={reps}
            onChange={(e) => setReps(e.target.value.trim())}
            aria-invalid={!wdhOk}
          />
        </label>
      </div>
      <p className="text-sm text-muted" id="stufe-hinweis">
        {kurzhantelAnzahl(ex) === 2 ? "Pro Hantel · " : ""}Gewichtsstufe {fmtGewicht(schritt)} kg.{" "}
        Dein Ziel zählt ab einem Arbeitssatz mit mindestens diesen Werten.
      </p>
      {!wdhOk ? (
        <p role="status" className="text-sm text-warnung">
          Gib eine ganze Wiederholungszahl ab 1 ein.
        </p>
      ) : (
        <>
          {last && !kgOk && (
            <p role="status" className="text-sm text-warnung">
              Wähle ein positives Gewicht in Schritten von {fmtGewicht(schritt)} kg.
            </p>
          )}
          {((!last && best) || (kg > 0 && !kgOk)) && (
            <Button full variant="secondary" onClick={() => setLast(fmtGewicht(vorschlag))}>
              {fmtGewicht(vorschlag)} kg übernehmen
            </Button>
          )}
          <div className="space-y-2 rounded-inner bg-surface-2 p-3" aria-live="polite">
            <p className="text-sm text-muted">Bisher bei mindestens {wdh} Wdh</p>
            <p className="font-display text-xl font-extrabold text-fg">
              {best ? fmtSatz(best.kg, best.wdh, false) : "Noch kein passender Satz"}
            </p>
            {kgOk && <p className="text-sm font-semibold text-fg">{stand.hinweis}</p>}
            {stand.serie.length >= 2 && (
              <TrendChart
                points={stand.serie.map((m) => ({
                  date: m.date,
                  value: m.kg,
                  label: fmtSatz(m.kg, m.wdh, false),
                }))}
              />
            )}
            {stand.serie.length > 0 && (
              <p className="text-xs text-muted">
                {stand.serie.length} {stand.serie.length === 1 ? "Vergleichstag" : "Vergleichstage"}{" "}
                mit passender Gewichtsstufe
                {stand.serie[0].rir == null ? " · Reserve unbekannt" : " · ähnliche Reserve"}
              </p>
            )}
          </div>
        </>
      )}
      <Button full disabled={!kgOk || !wdhOk} onClick={() => speichern({ kg, wdh })}>
        Ziel speichern
      </Button>
      {ziel && (
        <Button variant="ghost" full onClick={() => speichern(null)}>
          Ziel entfernen
        </Button>
      )}
      {wdhOk && stand.marken.length > 0 && (
        <section>
          <h3 className="mb-1 flex items-center gap-2 font-bold text-fg">
            <Trophy size={18} aria-hidden /> Deine Meilensteine
          </h3>
          <ul className="divide-y divide-line text-sm text-fg">
            {stand.marken
              .slice(-5)
              .reverse()
              .map((m) => (
                <li key={m.date} className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted">{fmtDateShort(m.date)}</span>
                  <span className="font-bold">
                    {m === stand.erreicht && "Ziel · "}
                    {fmtSatz(m.kg, m.wdh, false)}
                  </span>
                </li>
              ))}
          </ul>
        </section>
      )}
      <details className="text-sm text-muted">
        <summary className="min-h-11 cursor-pointer py-3 font-bold">
          Wie entsteht die Schätzung?
        </summary>
        <p>
          Der schwerste passende Arbeitssatz pro Tag zählt. Ich vergleiche dieselbe Übung am selben
          Ort mit gleicher Notiz und gleichem erfassten Modell. Ältere Sätze ohne Modell bleiben
          unter sich.
        </p>
        <p className="mt-2">
          Für den Trend brauche ich mindestens vier vergleichbare Tage über drei Wochen. Ich nutze
          die letzten zwölf Wochen, lasse zur Kontrolle jeweils einen Tag weg und runde den Zeitraum
          großzügig. Das ist eine grobe Orientierung. Steigere erst, wenn die Ausführung stimmt.
        </p>
        <p className="mt-2">
          Trainingspausen über zwei Wochen, leichte Tage und unklare Trends unterbrechen die
          Schätzung.
        </p>
      </details>
    </div>
  );
}

export function Kraftziele() {
  const {
    allLib,
    log,
    has,
    disabledExercises,
    activeGym,
    settings,
    phase,
    setKraftziele,
    weightStep,
    hantelStep,
  } = useTraining();
  const [wahl, waehle] = useState<string | null>(null);
  const ortId = activeGym?.id;
  const auswahl = useMemo(
    () =>
      availableExercises(allLib, has, disabledExercises)
        .filter(zielUebung)
        .sort((a, b) => a.name.localeCompare(b.name, "de")),
    [allLib, has, disabledExercises],
  );
  const reihen = useMemo(
    () => kraftreihen(log, ortId ?? "", new Set(auswahl.map((ex) => ex.id))),
    [log, ortId, auswahl],
  );
  if (!activeGym || !auswahl.length) return null;

  const ziele = gespeicherteZiele(settings);
  const hier = ziele.filter((z) => z.ortId === ortId && auswahl.some((ex) => ex.id === z.exId));
  const aktuell = hier[0];
  const erste =
    auswahl.find((e) => e.id === aktuell?.exId) ??
    auswahl.reduce((a, b) =>
      (reihen.get(a.id)?.length ?? 0) >= (reihen.get(b.id)?.length ?? 0) ? a : b,
    );
  const ex = auswahl.find((e) => e.id === wahl) ?? erste;
  const stand =
    aktuell &&
    zielstand(
      reihen.get(erste.id) ?? [],
      aktuell,
      stufeFuerUebung(erste, { weightStep, hantelStep }),
      phase,
    );
  const status = stand?.erreicht
    ? "Ziel erreicht"
    : aktuell
      ? "Dein Kraftziel"
      : "Kraftziel festlegen";
  const erstmal = !aktuell ? meilensteine(reihen.get(erste.id) ?? [], erste.repLow) : [];
  const letzte = erstmal[erstmal.length - 1];

  function speichern(wert: Pick<Kraftziel, "kg" | "wdh"> | null) {
    if (!ortId) return;
    const weitere = ziele.filter((z) => z.ortId !== ortId || z.exId !== ex.id);
    setKraftziele(wert ? [{ ...wert, ortId, exId: ex.id }, ...weitere] : weitere);
    waehle(null);
  }

  return (
    <>
      <Pressable
        data-testid="kraftziel"
        onClick={() => waehle(erste.id)}
        aria-haspopup="dialog"
        className="flex min-h-14 w-full items-center gap-3 rounded-card border-dick border-rand bg-surface-1 p-4 text-left"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-kachel bg-sonne text-sonne-auf">
          {stand?.erreicht ? <Trophy size={20} aria-hidden /> : <Target size={20} aria-hidden />}
        </span>
        <span className="block min-w-0 flex-1">
          <span className="block font-display text-lg font-extrabold text-fg">{status}</span>
          {aktuell && stand ? (
            <>
              <span className="block break-words text-sm font-bold text-fg">
                {erste.name} · {fmtSatz(aktuell.kg, aktuell.wdh, false)}
              </span>
              <span className="mt-1 block text-sm text-muted">{stand.hinweis}</span>
            </>
          ) : (
            <span className="block text-sm text-muted">
              {letzte
                ? "Bisherige Bestmarke · " +
                  erste.name +
                  " · " +
                  fmtSatz(letzte.kg, letzte.wdh, false)
                : "Übung und Zielgewicht wählen, Fortschritt verfolgen"}
            </span>
          )}
        </span>
        <ChevronRight className="shrink-0 text-muted" size={18} aria-hidden />
      </Pressable>
      <Sheet open={wahl !== null} onClose={() => waehle(null)} title="Kraftziel und Prognose">
        <p className="mb-3 text-sm text-muted">{activeGym.name} · Ein Ziel je Übung</p>
        <label className={beschreibung}>
          Übung
          <select className={feld + " mb-3"} value={ex.id} onChange={(e) => waehle(e.target.value)}>
            {auswahl.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
                {hier.some((z) => z.exId === e.id) ? " · Ziel" : ""}
              </option>
            ))}
          </select>
        </label>
        {wahl && (
          <Zielangaben
            key={activeGym.id + ex.id}
            ex={ex}
            tage={reihen.get(ex.id) ?? []}
            ziel={hier.find((z) => z.exId === ex.id)}
            speichern={speichern}
          />
        )}
      </Sheet>
    </>
  );
}

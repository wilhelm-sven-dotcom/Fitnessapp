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
  kraftprognose,
  zielPasst,
  zielUebung,
  type Krafttag,
} from "@/lib/kraftziel";
import { eindeutigesModell, katalogNr } from "@/lib/life-fitness";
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
  const training = useTraining();
  const { weightStep, hantelStep } = training;
  const schritt = stufeFuerUebung(ex, { weightStep, hantelStep });
  const [last, setLast] = useState(ziel ? fmtGewicht(ziel.kg) : "");
  const [reps, setReps] = useState(String(ziel?.wdh ?? ex.repLow));
  const kg = /^\d+([.,]\d{1,2})?$/.test(last) ? Number(last.replace(",", ".")) : NaN;
  const wdh = /^\d+$/.test(reps) ? Number(reps) : NaN;
  const wdhOk = Number.isSafeInteger(wdh) && wdh > 0;
  const kgOk = aufStufe(kg, schritt);
  const { stand, danach, best, vorschlag, naechsteStufe, modell, ohneModell } = kraftprognose(
    ex, tage, { kg: last ? kg : undefined, wdh }, schritt, training,
  );
  const vorschau = !last || !!danach;
  const ausblick = danach ?? stand;
  const zielKg = vorschau ? vorschlag : kg;
  const zuletzt = ausblick.serie[ausblick.serie.length - 1];
  return (
    <div className="space-y-3">
      {modell && (
        <p className="text-sm font-bold text-fg">
          LF1 {katalogNr(modell)} · {modell.label}
          {ohneModell && <span className="block font-normal text-muted">Bisherige Einträge ohne Modellangabe.</span>}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className={beschreibung}>
          Zielgewicht (kg)
          <input
            className={feld}
            inputMode="decimal"
            value={last}
            onChange={(e) => setLast(e.target.value.trim())}
            placeholder={vorschlag ? fmtGewicht(vorschlag) : "kg"}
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
          {kg > 0 && !kgOk ? (
            <Button full variant="secondary" onClick={() => setLast(fmtGewicht(Math.ceil(kg / schritt) * schritt))}>
              {fmtGewicht(Math.ceil(kg / schritt) * schritt)} kg übernehmen
            </Button>
          ) : best && naechsteStufe && vorschlag && (
            <div className="flex flex-wrap gap-2">
              {[...new Set([naechsteStufe, vorschlag])].map((wert) => (
                <Button
                  key={wert}
                  variant={kg === wert ? "strong" : "secondary"}
                  aria-pressed={kg === wert}
                  className="grow px-2 text-sm"
                  onClick={() => setLast(fmtGewicht(wert))}
                >
                  +{fmtGewicht(wert - best.kg)} kg · {fmtGewicht(wert)} kg
                </Button>
              ))}
            </div>
          )}
          <div className="space-y-2 rounded-inner bg-surface-2 p-3" aria-live="polite">
            <p className="text-sm text-muted">
              {best ? "Bestmarke · " + fmtSatz(best.kg, best.wdh, false) : "Noch kein passender Satz"}
            </p>
            {kgOk && stand.erreicht && <p className="text-sm font-bold text-fg">{stand.hinweis}</p>}
            {(!last || kgOk) && (
              <div data-testid="zielprognose" className="space-y-1">
                {zielKg && (
                  <p className="font-display text-lg font-extrabold text-fg">
                    {danach ? "Nächstes Ziel" : vorschau ? "Vorschau" : "Ziel"} · {fmtSatz(zielKg, wdh, false)}
                  </p>
                )}
                <p className="text-sm font-semibold text-fg">{ausblick.hinweis}</p>
                {ausblick.zeitraum && zuletzt && zielKg && (
                  <p className="text-sm font-bold tabular-nums text-accent-ink">
                    {ausblick.zeitraum} · noch {fmtGewicht(zielKg - zuletzt.kg)} kg
                  </p>
                )}
              </div>
            )}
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
          Die Vorschau zeigt ein längerfristiges Ziel. Wähle eine Gewichtsstufe oder gib dein Ziel ein und speichere es.
          Nach jedem gespeicherten oder korrigierten Training rechne ich neu.
        </p>
        <p className="mt-2">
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
  const training = useTraining();
  const {
    allLib,
    log,
    has,
    disabledExercises,
    activeGym,
    settings,
    setKraftziele,
    weightStep,
    hantelStep,
  } = training;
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
  const hier = ziele.filter((z) => auswahl.some((ex) => zielPasst(z, ex, activeGym)));
  const aktuell = hier[0];
  const erste =
    auswahl.find((e) => e.id === aktuell?.exId) ??
    auswahl.reduce((a, b) =>
      (reihen.get(a.id)?.length ?? 0) >= (reihen.get(b.id)?.length ?? 0) ? a : b,
    );
  const ex = auswahl.find((e) => e.id === wahl) ?? erste;
  const { stand, danach, vorschlag, best } = kraftprognose(
    erste, reihen.get(erste.id) ?? [], aktuell ?? { wdh: erste.repLow },
    stufeFuerUebung(erste, { weightStep, hantelStep }), training,
  );
  const status = stand?.erreicht
    ? "Ziel erreicht"
    : aktuell
      ? "Dein Kraftziel"
      : "Kraftziel festlegen";

  function speichern(wert: Pick<Kraftziel, "kg" | "wdh"> | null) {
    if (!ortId || !activeGym) return;
    const weitere = ziele.filter((z) => !zielPasst(z, ex, activeGym));
    const modell = eindeutigesModell(ex, activeGym.equip);
    const neu = wert && { ...wert, ortId, exId: ex.id, modell };
    setKraftziele(neu ? [neu, ...weitere] : weitere);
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
              {best
                ? "Bisherige Bestmarke · " +
                  erste.name +
                  " · " +
                  fmtSatz(best.kg, best.wdh, false)
                : "Übung und Zielgewicht wählen, Fortschritt verfolgen"}
            </span>
          )}
          {(!aktuell || danach) && vorschlag && (danach ?? stand).wochen && (
            <span className="mt-1 block text-sm font-bold text-accent-ink">
              Vorschau · {fmtSatz(vorschlag, aktuell?.wdh ?? erste.repLow, false)} · {(danach ?? stand).hinweis}
            </span>
          )}
        </span>
        <ChevronRight className="shrink-0 text-muted" size={18} aria-hidden />
      </Pressable>
      <Sheet open={wahl !== null} onClose={() => waehle(null)} title="Kraftziel und Prognose">
        <p className="mb-3 text-sm text-muted">{activeGym.name} · Ein Ziel je Übung und Gerät</p>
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

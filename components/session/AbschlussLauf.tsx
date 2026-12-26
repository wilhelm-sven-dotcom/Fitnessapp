"use client";

import { Check, Footprints, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import { TimedSet } from "@/components/workout/TimedSet";
import { LAUFBAND, laufText, laufWerte, type LaufEntwurf } from "@/lib/laufband";
import type { ActiveSessionState } from "@/lib/active-session";
import { schontMuskeln } from "@/lib/erholung";

export function AbschlussLauf({ state, disabled, onEntwurf, onLauf }: {
  state: ActiveSessionState;
  disabled: boolean;
  onEntwurf: (entwurf?: LaufEntwurf) => void;
  onLauf: (lauf: LaufEntwurf | null) => void;
}) {
  const { geschont, allLib } = useTraining();
  const [verwerfen, setVerwerfen] = useState(false);
  const ex = allLib.find(e => e.id === LAUFBAND);
  if (!ex) return null;
  const platz = state.session.items.find(it => it.exerciseId === LAUFBAND);
  const eintrag = platz && state.entries[platz.id]?.[0];
  const vorher = eintrag?.reps ? eintrag : undefined;
  const entwurf = state.laufbandEntwurf;
  const laeuft = entwurf?.start != null;
  const aendern = (werte: Partial<LaufEntwurf>) => {
    if (entwurf) onEntwurf({ ...entwurf, ...werte });
  };
  const werte = entwurf && laufWerte(entwurf);
  const schonen = !schontMuskeln(ex, geschont);
  const oeffnen = () => {
    setVerwerfen(false);
    onEntwurf({
      minuten: vorher?.reps || "10",
      km: vorher?.streckeM ? String(vorher.streckeM / 1000).replace(".", ",") : "",
      start: null, sek: 0,
    });
  };
  const schliessen = () => {
    if (laeuft || entwurf?.sek) setVerwerfen(true);
    else onEntwurf();
  };
  const eingabe = "mt-1 h-12 w-full rounded-inner border-dick border-rand bg-surface-1 px-3 text-lg font-bold tabular-nums text-fg focus-visible:ring-2 focus-visible:ring-fokus";
  return (
    <section aria-label="Laufband" className="mt-4">
      {vorher ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border-dick border-rand bg-surface-1 p-3">
          <div className="min-w-0">
            <h3 className="flex items-center gap-1 font-display font-extrabold text-fg">
              <Check size={18} aria-hidden /> Laufband
            </h3>
            <p className="mt-1 text-sm font-bold tabular-nums text-muted">{laufText(vorher)}</p>
          </div>
          <Button type="button" disabled={disabled} variant="secondary" onClick={oeffnen} aria-haspopup="dialog" className="px-3 text-sm">
            <Pencil size={16} aria-hidden /> Lauf bearbeiten
          </Button>
        </div>
      ) : (
        <Button type="button" disabled={disabled} full variant="secondary" onClick={oeffnen} aria-haspopup="dialog">
          <Plus size={19} aria-hidden /> Laufband hinzufügen
        </Button>
      )}
      {entwurf && (
        <Sheet open title="Laufband" onClose={schliessen} footer={verwerfen ? (
          <div className="space-y-2">
            <p className="text-sm font-bold text-fg">Diese Zeitmessung verwerfen?</p>
            <Button full onClick={() => setVerwerfen(false)}>Zurück zur Uhr</Button>
            <Button full variant="secondary" onClick={() => onEntwurf()}>Zeit verwerfen</Button>
          </div>
        ) : (
          <Button full disabled={!werte || disabled} onClick={() => onLauf(entwurf)}>
            <Check size={18} aria-hidden /> {laeuft ? "Zuerst Uhr anhalten" : vorher ? "Lauf aktualisieren" : "Lauf eintragen"}
          </Button>
        )}>
          <div className="space-y-3">
            <p className="flex items-start gap-2 text-sm leading-snug text-muted">
              <Footprints size={22} className="shrink-0 text-accent-ink" aria-hidden />
              Übernimm die Werte vom Laufband oder starte die Uhr. Der Lauf zählt zu dieser Einheit.
            </p>
            {(schonen || state.backTraffic === "red") && (
              <p className="rounded-inner bg-sonne p-3 text-sm font-semibold text-sonne-auf">
                {state.backTraffic === "red" ? "Du hast einen gereizten Rücken angegeben." : "Du schonst heute deine Beine."}
                {" "}Starte nur, wenn du dich schmerzfrei bewegen kannst. Deine Schonung bleibt aktiv.
              </p>
            )}
            <div className="grid grid-cols-4 gap-1.5">
              {[5, 10, 15, 20].map(n => (
                <button key={n} type="button" aria-pressed={entwurf.minuten === String(n)}
                  disabled={laeuft} onClick={() => aendern({ minuten: String(n), zielMin: undefined })}
                  className="min-h-11 rounded-pill border-dick border-rand text-sm font-bold text-fg aria-pressed:bg-sonne aria-pressed:text-sonne-auf disabled:opacity-60">
                  {n} Min
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="min-w-0 text-sm font-semibold text-fg">
                Dauer (Min)
                <input type="text" inputMode="numeric" maxLength={3} readOnly={laeuft}
                  aria-label="Dauer in Minuten" className={eingabe} value={entwurf.minuten}
                  onChange={e => aendern({ minuten: e.target.value.replace(/\D/g, ""), zielMin: undefined })} />
              </label>
              <label className="min-w-0 text-sm font-semibold text-fg">
                Strecke (km)
                <input type="text" inputMode="decimal" maxLength={7} placeholder="Optional"
                  aria-label="Strecke in km" className={eingabe} value={entwurf.km}
                  onChange={e => aendern({ km: e.target.value })} />
              </label>
            </div>
            {!werte && !laeuft && (
              <p role="status" className="text-sm font-bold text-gefahr">
                {Number(entwurf.minuten) > 0 ? "Strecke prüfen, zum Beispiel 2,5 km, oder leer lassen." : "Trage mindestens eine Minute ein."}
              </p>
            )}
            {(Number(entwurf.minuten) > 0 || entwurf.sek > 0) && (
              <TimedSet zielSek={Number(entwurf.zielMin ?? entwurf.minuten) * 60} messung={{
                start: entwurf.start, sek: entwurf.sek,
                onZeit: (start, sek) => {
                  // Beim Fortsetzen bleibt das Zeitziel erhalten, auch wenn
                  // wir beim Anhalten die gemessene Dauer zum Eintragen anbieten.
                  const ziel = entwurf.zielMin ?? entwurf.minuten;
                  if (start != null) aendern({ start, sek, zielMin: ziel, minuten: ziel });
                  else if (sek > 0) aendern({ start, sek, minuten: String(Math.max(1, Math.round(sek / 60))) });
                  else aendern({ start, sek, minuten: ziel, zielMin: undefined });
                },
              }} />
            )}
            {!laeuft && entwurf.sek > 0 && (
              <p className="text-sm text-muted">Die gemessene Zeit wird auf ganze Minuten gerundet. Du kannst die Dauer oben ändern.</p>
            )}
            {vorher && !laeuft && (
              <Button variant="ghost" full onClick={() => onLauf(null)}>
                <Trash2 size={17} aria-hidden /> Lauf entfernen
              </Button>
            )}
          </div>
        </Sheet>
      )}
    </section>
  );
}

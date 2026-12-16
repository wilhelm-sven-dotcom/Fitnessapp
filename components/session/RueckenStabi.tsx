"use client";

import { useReducedMotion } from "framer-motion";
import { Check, Minus, Pause, Play, Plus, Undo2 } from "lucide-react";
import { useState } from "react";
import { BewegungsBild } from "@/components/bewegung/BewegungsBild";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import type { ActiveSessionState } from "@/lib/active-session";
import { stabiDosis } from "@/lib/ruecken-verlauf";
import { STABI, stabiPlan, stabiText } from "@/lib/ruecken-stabi";
import type { StabiEintrag, TrafficLight } from "@/lib/types";

export function RueckenStabi({ state, ampel, onChange, disabled }: {
  state: ActiveSessionState;
  ampel: TrafficLight | null;
  onChange: (saetze: StabiEintrag[], stopp?: boolean) => void;
  disabled: boolean;
}) {
  const { log, allLib, settings, geschont, disabledExercises, backSafeActive } = useTraining();
  const [runde, setRunde] = useState<StabiEintrag["id"][]>([]);
  const [menge, setMenge] = useState(4);
  const reduziert = useReducedMotion();
  const standbild = !!reduziert || settings.zoetrope === false;
  const [pause, setPause] = useState(standbild);
  const { ids, fertig, grund } = stabiPlan(state, ampel, allLib, {
    schonung: backSafeActive, geschont, verletzungen: settings.athleteProfile?.injuries, inaktiv: disabledExercises,
  });
  const offen = ids.filter(id => !fertig.some(e => e.id === id));
  const jetzt = runde[0];
  const uebung = STABI[jetzt];
  const dosis = jetzt && stabiDosis(log, jetzt);
  const weiter = (erledigt: boolean) => {
    if (erledigt && offen.includes(jetzt)) onChange([...fertig, { id: jetzt, proSeite: menge }]);
    setMenge(runde[1] ? stabiDosis(log, runde[1]).menge : 4);
    setPause(standbild);
    setRunde(runde.slice(1));
  };
  return (
    <section aria-label="Rücken-Stabi" className="mt-3 space-y-2 border-t border-line pt-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-display text-lg font-extrabold text-fg">Rücken-Stabi</h3>
        <span className="text-xs font-semibold text-muted">Freiwillig · Matte</span>
      </div>
      {fertig.length > 0 && (
        <div className="rounded-inner bg-surface-2 px-3 py-1 text-sm font-semibold text-fg">
          <p role="status" className="pt-1.5">{stabiText(fertig)}</p>
          <button type="button" className="flex min-h-11 items-center gap-1 font-bold text-accent-ink"
            disabled={disabled} onClick={() => onChange(fertig.slice(0, -1))}>
            <Undo2 size={16} aria-hidden /> Letzte Übung zurücknehmen
          </button>
        </div>
      )}
      {grund ? (
        <p className="text-sm leading-snug text-muted">{grund}</p>
      ) : offen.length ? (
        <>
          <div className="flex gap-2">
            {offen.map(id => (
              <div key={id} className="min-w-0 flex-1">
                <div className="aspect-bild max-w-36 overflow-hidden rounded-inner border border-line bg-surface-2">
                  <BewegungsBild id={id} steht klein />
                </div>
                <p className="mt-1 text-sm font-bold text-fg">{STABI[id].name}</p>
              </div>
            ))}
          </div>
          <p className="text-sm leading-snug text-muted">Eine leichte Runde für den Rumpf, ohne Gewicht. Starte nur, wenn du dich schmerzfrei bewegen kannst.</p>
          <Button type="button" variant="secondary" full disabled={disabled}
            onClick={() => { setRunde(offen); setMenge(stabiDosis(log, offen[0]).menge); setPause(standbild); }}>
            <Play size={16} aria-hidden /> {fertig.length ? "Stabi fortsetzen" : "Rücken-Stabi starten"}
          </Button>
        </>
      ) : <p className="text-sm text-muted">Block abgeschlossen. Prüfe, wie sich dein Rücken jetzt anfühlt.</p>}
      {ampel === "red" && (
        <p className="text-sm font-bold text-fg">Bei neuer Beinschwäche, Taubheit im Schritt oder Problemen mit Blase oder Darm sofort medizinische Hilfe holen.</p>
      )}
      {uebung && offen.includes(jetzt) && (
        <Sheet open title={uebung.name} onClose={() => setRunde([])} scrollKey={jetzt}
          footer={<>
            <Button full onClick={() => weiter(true)}>
              <Check size={18} aria-hidden /> Übung erledigt
            </Button>
            <div className="flex flex-wrap justify-between gap-x-1">
              <button type="button" className="min-h-11 px-1 text-sm font-bold text-muted" onClick={() => weiter(false)}>Überspringen</button>
              <button type="button" className="min-h-11 px-1 text-sm font-bold text-gefahr"
                onClick={() => { setRunde([]); onChange(fertig, true); }}>Stopp bei Beschwerden</button>
            </div>
          </>}>
          <div className="space-y-3">
            <button type="button" className="relative mx-auto block aspect-bild w-full max-w-56 overflow-hidden rounded-card border-dick border-rand bg-surface-2"
              aria-label={pause ? "Bewegung abspielen" : "Bewegung anhalten"} onClick={() => setPause(!pause)}>
              <BewegungsBild id={jetzt} steht={pause} manuellGestartet={!pause} titel={uebung.name} />
              <span className="absolute bottom-1 right-1 rounded-full bg-surface-1 p-2 text-fg">
                {pause ? <Play size={16} /> : <Pause size={16} />}
              </span>
            </button>
            <p className="text-sm font-semibold text-fg">{uebung.start} {uebung.bewegung}</p>
            <p className="text-sm text-muted"><b>Leichter geht es so.</b> {uebung.leicht}</p>
            <div className="flex items-center justify-between gap-2">
              <Button variant="secondary" className="h-11 w-11 p-0" aria-label="Eine je Seite weniger" disabled={menge <= 1} onClick={() => setMenge(menge - 1)}><Minus size={19} /></Button>
              <span role="status" className="text-center font-display text-lg font-extrabold text-fg">{menge} je Seite</span>
              <Button variant="secondary" className="h-11 w-11 p-0" aria-label="Eine je Seite mehr" disabled={menge >= 6} onClick={() => setMenge(menge + 1)}><Plus size={19} /></Button>
            </div>
            {dosis?.tipp && <p className="text-sm font-bold text-fg">{dosis.tipp}</p>}
            <p className="text-sm text-muted">Trage nur geschaffte Wiederholungen ein. Mach nach Bedarf Pause. Bei Schmerzen oder Ausstrahlung ins Bein sofort aufhören.</p>
          </div>
        </Sheet>
      )}
    </section>
  );
}

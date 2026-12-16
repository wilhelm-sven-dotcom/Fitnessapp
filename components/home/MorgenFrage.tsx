"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { morgenCheck, rueckenBilanz, type MorgenWahl } from "@/lib/ruecken-verlauf";

const antworten = {
  green: "Gut", yellow: "Empfindlich", red: "Schmerzen", ausgelassen: "Ausgelassen",
};

const hinweis = "Bei wiederkehrenden, anhaltenden oder ins Bein ausstrahlenden Beschwerden lass dich ärztlich oder physiotherapeutisch beraten.";

export function MorgenFrage() {
  const { log, meldeRuecken, saving } = useTraining();
  const [offen, aendere] = useState(false);
  const [sendet, warte] = useState(false);
  const [fehler, melde] = useState(false);
  const gestern = morgenCheck(log);
  if (!gestern) return null;
  const { wert, schonen } = gestern;
  const wiederholt = rueckenBilanz(log).wiederholt;
  const waehle = async (wahl: MorgenWahl) => {
    if (sendet || saving) return;
    warte(true);
    melde(false);
    try {
      if (await meldeRuecken(gestern.gestern, wahl)) aendere(false);
      else melde(true);
    } catch { melde(true); }
    finally { warte(false); }
  };
  return (
    <section className="mb-3 rounded-card border-dick border-rand bg-surface-1 px-3 py-2" aria-label="Rücken am Folgetag">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-display font-extrabold text-fg">
          <ShieldCheck className="shrink-0" size={18} aria-hidden />
          {wert && !offen ? "Rücken · " + antworten[wert] : "Dein Rücken heute"}
        </h2>
        <button type="button" className="min-h-11 px-1 text-sm font-bold text-accent-ink"
          disabled={sendet || saving}
          onClick={() => wert ? aendere(!offen) : void waehle("ausgelassen")}>
          {wert ? offen ? "Abbrechen" : "Ändern" : "Auslassen"}
        </button>
      </div>
      {(!wert || offen) && (
        <>
          <p className="mb-2 text-sm text-muted">Wie fühlt sich dein unterer Rücken nach dem gestrigen Training an?</p>
          <div className="mb-1 flex flex-wrap gap-1.5">
            {(["green", "yellow", "red"] as const).map(w => (
              <Button key={w} type="button" variant={w === wert ? "strong" : "secondary"}
                className="min-h-12 flex-auto px-2 text-sm" disabled={sendet || saving}
                onClick={() => void waehle(w)}>{antworten[w]}</Button>
            ))}
          </div>
        </>
      )}
      {fehler && <p role="alert" className="text-sm text-gefahr">Konnte nicht speichern. Bitte versuche es erneut.</p>}
      {schonen && !offen && (
        <div role="status" className="space-y-1 pb-1 text-sm text-fg">
          <p>ATLAS schont heute deinen Rücken. Lass die Rücken-Stabi aus. Bei Schmerzen das Training unterbrechen.</p>
          {wert === "red" && <p>Bei neuer Beinschwäche, Taubheit im Schritt oder Problemen mit Blase oder Darm sofort medizinische Hilfe holen.</p>}
        </div>
      )}
      {(wiederholt || wert === "red") && <p className="pb-1 text-sm font-semibold text-fg">{hinweis}</p>}
    </section>
  );
}

export function RueckenBilanz() {
  const { log } = useTraining();
  const { muster, auffaellig, gesamt, wiederholt } = rueckenBilanz(log);
  if (!gesamt && !wiederholt) return null;
  return (
    <Card>
      <h3 className="font-display text-lg font-extrabold text-fg">Rücken am Folgetag</h3>
      <p className="mt-1 text-sm text-muted">In den letzten 12 Wochen hast du an {auffaellig} von {gesamt} erfassten Folgetagen Beschwerden gemeldet.</p>
      {muster.map((m, i) => <div key={i} className="mt-2 rounded-inner bg-surface-2 p-3 text-sm text-fg">
        <p className="font-bold">{m.name}</p>
        <p>Beschwerden am Morgen nach {m.nach} von {m.mit} Trainingstagen mit dieser Übung und nach {m.sonst} von {m.ohne} Tagen ohne sie.</p>
      </div>)}
      <p className="mt-2 text-sm text-muted">{muster.length
        ? "Die Übungen eines Tages, Schlaf und Alltagsbelastung wirken zusammen. Der Vergleich zeigt keine Ursache."
        : "ATLAS sucht Unterschiede ab je drei Trainingstagen mit und ohne eine Übung. Bisher zeigt sich kein verlässliches Muster."}</p>
      {wiederholt && <p className="mt-2 text-sm font-semibold text-fg">{hinweis}</p>}
    </Card>
  );
}

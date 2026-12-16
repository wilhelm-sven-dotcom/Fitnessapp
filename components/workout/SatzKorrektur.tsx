"use client";

import { Minus, Plus, RotateCcw, Trash2 } from "lucide-react";
import { useId, useRef, useState, type Ref } from "react";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { EingabeFrage } from "@/components/workout/EingabeFrage";
import { INTENSITY_OPTIONS, RIR_OPTIONS, Scale } from "@/components/workout/Scale";
import { eingabeHinweis, type EingabeHinweis } from "@/lib/eingabeschutz";
import { fmtGewicht, fmtSatz } from "@/lib/format";
import type { SetEntry } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  satz: SetEntry;
  titel: string;
  gewicht: boolean;
  zeit: boolean;
  hantelpaar?: boolean;
  stufe: number;
  onClose: () => void;
  onSave: (neu: SetEntry | null) => void;
}

function Zahlenfeld({
  name, wert, aendern, schritt, fehler, jeHantel, weiter, feld,
}: {
  name: "Gewicht in kg" | "Wiederholungen" | "Sekunden";
  wert: string;
  aendern: (wert: string) => void;
  schritt: number;
  fehler?: string;
  jeHantel?: boolean;
  weiter?: () => void;
  feld?: Ref<HTMLInputElement>;
}) {
  const id = useId();
  const kg = name === "Gewicht in kg";
  const zahl = Number(wert.trim().replace(",", "."));
  const schrittText = kg ? `Gewicht ${fmtGewicht(schritt)} kg`
    : name === "Sekunden" ? "Eine Sekunde" : "Eine Wiederholung";

  function taste(richtung: 1 | -1) {
    const basis = Number.isFinite(zahl) && zahl > 0 ? zahl : 0;
    const neu = Math.round((basis + richtung * schritt) * 100) / 100;
    return (
      <Pressable
        type="button"
        aria-label={`${schrittText} ${richtung === 1 ? "mehr" : "weniger"}`}
        disabled={neu <= 0}
        className={cn(
          "flex h-[52px] w-[52px] shrink-0 touch-manipulation items-center justify-center rounded-full border-dick border-rand disabled:opacity-40",
          richtung === 1 ? "bg-sonne text-sonne-auf" : "bg-surface-1 text-fg",
        )}
        onClick={() => aendern(kg ? fmtGewicht(neu) : String(neu))}
      >
        {richtung === 1 ? <Plus size={21} aria-hidden /> : <Minus size={21} aria-hidden />}
      </Pressable>
    );
  }

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
        <label htmlFor={id} className="text-sm font-bold text-fg">{name}</label>
        {jeHantel && <span id={id + "-paar"} className="text-sm font-semibold text-accent-ink">je Hantel</span>}
      </div>
      <div className="flex items-center gap-2">
        {taste(-1)}
        <input
          id={id}
          ref={feld}
          type="text"
          inputMode={kg ? "decimal" : "numeric"}
          enterKeyHint={weiter ? "next" : "done"}
          autoComplete="off"
          value={wert}
          aria-invalid={!!fehler}
          aria-describedby={jeHantel ? id + "-paar" : undefined}
          aria-errormessage={fehler ? id + "-fehler" : undefined}
          onChange={e => aendern(e.currentTarget.value)}
          onFocus={e => e.currentTarget.select()}
          onKeyDown={e => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (weiter) weiter();
            else e.currentTarget.blur();
          }}
          className="h-14 min-w-0 flex-1 rounded-inner border-dick border-rand bg-surface-2 px-1 text-center font-display text-3xl font-extrabold tabular-nums text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        />
        {taste(1)}
      </div>
      {fehler && <p role="alert" id={id + "-fehler"} className="mt-1 text-sm text-warnung">{fehler}</p>}
    </div>
  );
}

/** Ein lokaler Entwurf. Weder Tippen noch ein abgebrochener Löschversuch
 * verändert die Einheit oder startet eine Satzpause. */
export function SatzKorrektur({
  satz, titel, gewicht, zeit, hantelpaar, stufe, onClose, onSave,
}: Props) {
  const [last, setLast] = useState(() => String(satz.weight ?? "").replace(".", ","));
  const [menge, setMenge] = useState(() => String(satz.reps ?? ""));
  const [note, setNote] = useState(zeit ? satz.intensity : satz.rir);
  const [rueckfrage, setRueckfrage] = useState(false);
  const [pruefung, setPruefung] = useState<{ hinweis: EingabeHinweis; neu: SetEntry } | null>(null);
  const feld = useRef<HTMLInputElement>(null);
  const lastFeld = useRef<HTMLInputElement>(null);
  const kg = last.trim().replace(",", ".");
  const anzahl = menge.trim();
  const optional = !String(satz.weight ?? "").trim();
  const kgFehler = gewicht && !(optional && !kg) &&
    (!/^\d+(?:\.\d{1,2})?$/.test(kg) || Number(kg) <= 0 || !Number.isSafeInteger(Math.round(Number(kg) * 100)))
    ? "Gib ein Gewicht über 0 mit höchstens zwei Nachkommastellen ein." : undefined;
  const mengenFehler = !/^\d+$/.test(anzahl) || Number(anzahl) < 1 || !Number.isSafeInteger(Number(anzahl))
    ? "Gib eine ganze Zahl ab 1 ein." : undefined;
  const bewertung = zeit ? "Intensität" : "RIR";

  function speichern() {
    if (kgFehler || mengenFehler) return;
    const neu = { ...satz, reps: String(Number(anzahl)) };
    if (gewicht && kg) neu.weight = String(Number(kg));
    if (!satz.warmup) {
      const key = zeit ? "intensity" : "rir";
      if (note == null) delete neu[key];
      else neu[key] = note;
    }
    const hinweis = eingabeHinweis(neu, { vorher: satz, zeit, hantel: hantelpaar, korrektur: true });
    if (hinweis) setPruefung({ hinweis, neu });
    else onSave(neu);
  }

  return (
    <Sheet open title={titel} onClose={onClose} footer={rueckfrage ? (
      <div className="flex gap-2">
        <Button type="button" className="min-h-12 flex-1 touch-manipulation px-2" variant="secondary" onClick={() => setRueckfrage(false)}>
          Abbrechen
        </Button>
        <Button type="button" className="min-h-12 flex-1 touch-manipulation px-2" variant="danger" onClick={() => onSave(null)}>
          Entfernen
        </Button>
      </div>
    ) : (
      <div className="flex gap-2">
        <Button type="button" variant="ghost" className="min-h-12 shrink-0 touch-manipulation px-2 text-sm" onClick={onClose}>
          Abbrechen
        </Button>
        <Button type="button" className="min-h-[52px] min-w-0 flex-1 touch-manipulation px-2 text-sm min-[375px]:text-base"
          disabled={!!kgFehler || !!mengenFehler} onClick={speichern}>
          Korrektur speichern
        </Button>
      </div>
    )}>
      {rueckfrage ? (
        <div role="alert" className="space-y-2 text-fg">
          <p className="font-bold">Nur diesen Eintrag entfernen?</p>
          <p className="text-sm text-muted">{fmtSatz(satz.weight, satz.reps, zeit)} · Alle anderen Sätze bleiben erhalten.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {gewicht && (
            <Zahlenfeld name="Gewicht in kg" wert={last} aendern={setLast} jeHantel={hantelpaar}
              schritt={stufe} fehler={kgFehler} feld={lastFeld} weiter={() => feld.current?.focus()} />
          )}
          <Zahlenfeld name={zeit ? "Sekunden" : "Wiederholungen"} wert={menge}
            aendern={setMenge} schritt={1} fehler={mengenFehler} feld={feld} />
          {!satz.warmup && (
            <div role="group" aria-label={bewertung}>
              <div className="flex items-center justify-between gap-1">
                <div>
                  <p className="text-sm font-bold text-fg">{zeit ? "Intensität" : "Wdh. in Reserve (RIR)"}</p>
                  <p className="text-xs text-muted">
                    {zeit ? "1 heißt leicht, 5 heißt am Limit." : "Wie viele wären noch möglich gewesen?"}
                  </p>
                </div>
                <Button type="button" variant="ghost" aria-label="Bewertung zurücksetzen"
                  className="min-h-12 w-12 shrink-0 touch-manipulation px-0 text-accent-ink"
                  disabled={note == null} onClick={() => setNote(undefined)}>
                  <RotateCcw size={20} aria-hidden />
                </Button>
              </div>
              <Scale label="" className="[&_button]:h-12 [&_button]:touch-manipulation"
                options={zeit ? INTENSITY_OPTIONS : RIR_OPTIONS} value={note} onPick={setNote} />
            </div>
          )}
          <div className="border-t border-line pt-1">
            <Button type="button" full variant="ghost" className="min-h-12 touch-manipulation text-sm text-gefahr"
              onClick={() => setRueckfrage(true)}>
              <Trash2 size={16} aria-hidden /> Eintrag entfernen
            </Button>
          </div>
        </div>
      )}
      {pruefung && (
        <EingabeFrage
          hinweis={pruefung.hinweis}
          onClose={() => {
            setPruefung(null);
            const eingabe = pruefung.hinweis.feld === "weight" ? lastFeld : feld;
            requestAnimationFrame(() => eingabe.current?.focus());
          }}
          onConfirm={() => {
            setPruefung(null);
            onSave(pruefung.neu);
          }}
        />
      )}
    </Sheet>
  );
}

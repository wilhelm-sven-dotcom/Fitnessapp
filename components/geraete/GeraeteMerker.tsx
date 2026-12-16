"use client";

import { ChevronRight, Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { geraetefelder, geraeteschluessel, geraetewerte, type Geraetewerte } from "@/lib/geraetewerte";
import { katalogNr, type Modell } from "@/lib/life-fitness";
import type { Exercise, GymProfile } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  ort: GymProfile;
  modell: Modell;
  ex: Exercise;
  nurLesen?: boolean;
  weiter?: () => void;
}

/** Das Formular liegt außerhalb der animierten Anleitung. Damit verdecken
 * weder ihr Scrollbereich noch die Satzleiste den Speichern-Knopf. */
export function GeraeteMerker({ ort, modell, ex, nurLesen, weiter }: Props) {
  const { settings, setGeraetewerte } = useTraining();
  const id = geraeteschluessel(ort.id, modell.key, ex.id);
  const werte = geraetewerte(settings.geraetewerte?.[id]);
  const [entwurf, setzen] = useState<Geraetewerte | null>(null);
  const [entfernen, bestaetigen] = useState(false);

  const schliessen = () => {
    setzen(null);
    bestaetigen(false);
  };
  const speichern = (neu: Geraetewerte | null) => {
    setGeraetewerte(id, neu);
    schliessen();
  };

  if (nurLesen && !werte) return null;
  const text = werte && (
    <span className="block min-w-0 flex-1 text-sm leading-snug text-fg [overflow-wrap:anywhere]">
      {geraetefelder.filter(f => werte[f.id]).map(({ id, kurz }, i) => (
        <span key={id} className={kurz ? undefined : "block"}>
          {i > 0 && kurz && " · "}
          {kurz && <b>{kurz} </b>}{werte[id]}
        </span>
      ))}
    </span>
  );
  if (nurLesen) return <div className="mb-2 rounded-inner bg-surface-2 px-3 py-2">{text}</div>;
  const neu = geraetewerte(entwurf ?? undefined);
  return (
    <div className="mb-2 flex flex-wrap items-center gap-1.5">
      <Pressable
        type="button"
        aria-haspopup="dialog"
        data-testid="geraetewerte"
        onClick={() => setzen(werte ?? {})}
        className={cn(
          "flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-inner px-3 py-2 text-left text-sm font-semibold text-accent-ink",
          werte ? "border border-line bg-surface-1" : "bg-surface-2",
        )}
      >
        <SlidersHorizontal size={17} aria-hidden className="shrink-0" />
        {text ?? "Gerät einstellen"}
        {werte && (
          <>
            <span className="sr-only">Geräteeinstellungen ändern</span>
            <Pencil size={15} aria-hidden className="shrink-0" />
          </>
        )}
      </Pressable>
      {weiter && (
        <Pressable type="button" onClick={weiter} aria-label={`Nächstes Modell, aktuell ${modell.label}`}
          className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-pill bg-surface-2 px-2 text-sm font-bold text-fg">
          {katalogNr(modell)} <ChevronRight size={16} aria-hidden />
        </Pressable>
      )}
      {weiter && (
        <p className="w-full text-xs text-muted">
          Die Ansicht wechselt das Modell. Prüfe dein Gewicht am jeweiligen Gerät.
        </p>
      )}

      {entwurf && createPortal(
        <Sheet open title="Geräteeinstellungen" onClose={schliessen} footer={
          entfernen ? (
            <div className="flex gap-2">
              <Button variant="secondary" className="flex-1 px-2" onClick={() => bestaetigen(false)}>Abbrechen</Button>
              <Button variant="danger" className="flex-1 px-2" onClick={() => speichern(null)}>Entfernen</Button>
            </div>
          ) : (
            <Button full disabled={!neu} onClick={() => neu && speichern(neu)}>Einstellungen speichern</Button>
          )
        }>
          <div className="mb-3 text-sm text-muted [overflow-wrap:anywhere]">
            <p className="font-bold text-fg">{katalogNr(modell)} · {modell.label}</p>
            <p>{ort.name} · {ex.name}</p>
          </div>
          {entfernen ? (
            <p className="font-bold text-fg">Deine Einstellungen für diese Übung an diesem Gerät entfernen?</p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                {geraetefelder.map(f => (
                  <label key={f.id} className={cn("min-w-0 text-sm font-semibold text-fg",
                    f.id !== "sitz" && f.id !== "lehne" && "col-span-2")}>
                    {f.label}
                    <input type="text" autoComplete="off" maxLength={f.max}
                      value={entwurf[f.id] ?? ""}
                      onChange={e => setzen({ ...entwurf, [f.id]: e.target.value })}
                      placeholder={f.beispiel}
                      className="mt-1 min-h-11 w-full min-w-0 rounded-inner border border-line bg-surface-2 px-2 text-base font-normal text-fg placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                    />
                  </label>
                ))}
              </div>
              {werte && (
                <Button full variant="ghost" className="mt-3 text-sm text-gefahr" onClick={() => bestaetigen(true)}>
                  <Trash2 size={16} aria-hidden /> Einstellungen entfernen
                </Button>
              )}
            </>
          )}
        </Sheet>,
        document.body,
      )}
    </div>
  );
}

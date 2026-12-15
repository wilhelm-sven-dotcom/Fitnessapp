"use client";

import { useReducedMotion } from "framer-motion";
import { Pause, Play, RefreshCw } from "lucide-react";
import { useRef, useState } from "react";
import { BewegungsBild } from "@/components/bewegung/BewegungsBild";
import { GeraetBild } from "@/components/geraete/GeraetBild";
import { PhasenFigur } from "@/components/phasen/PhasenFigur";
import { Pressable } from "@/components/ui/pressable";
import { hatBewegung } from "@/lib/bewegung";
import { geraetName, geraetVon } from "@/lib/geraete";
import { katalogNr, type Modell } from "@/lib/life-fitness";
import { figurFor } from "@/lib/phasen/figuren";
import type { Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Pro Übung neu einhängen. Die Animation veranschaulicht die Bewegung,
 *  der Foto-Wechsel zeigt das wirklich ausgewählte Modell am Ort. */
export function UebungsBild({
  ex,
  modell,
  animation,
}: {
  ex: Exercise;
  modell?: Modell;
  animation: boolean;
}) {
  const reduziert = useReducedMotion();
  const bewegt = hatBewegung(ex.id);
  const geraet = geraetVon(ex);
  const [foto, setFoto] = useState(false);
  const bild = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<number | null>(null);
  const automatik = animation && !reduziert;
  const manuell = phase ?? (automatik ? undefined : 0);
  const zeigeBewegung = bewegt && !foto;

  const anhalten = () => {
    // Dieselbe Position wie im laufenden CSS-Film, ohne zweiten Taktgeber.
    const element = bild.current?.firstElementChild;
    const x = element ? parseFloat(getComputedStyle(element).backgroundPositionX) : 0;
    setPhase(Math.max(0, Math.min(3, Math.round(((x || 0) * 3) / 100))));
  };

  if (!bewegt && !geraet)
    return (
      <div className="mb-3 flex items-center gap-4 rounded-inner bg-surface-2 p-3">
        <div className="w-16 shrink-0" aria-hidden>
          <PhasenFigur figur={figurFor(ex)} color="var(--fg)" />
        </div>
        <span className="text-sm text-muted">Symbolbild · {ex.tag}</span>
      </div>
    );

  return (
    <div className="mb-3">
      <div
        ref={bild}
        className="mx-auto aspect-bild w-full max-w-[46dvh] overflow-hidden rounded-card border-dick border-rand bg-surface-1"
      >
        {zeigeBewegung ? (
          <BewegungsBild
            id={ex.id}
            phase={manuell}
            titel={
              manuell == null ? `Bewegung: ${ex.name}` : `${ex.name}, Bild ${manuell + 1} von 4`
            }
          />
        ) : (
          geraet && (
            <GeraetBild modell={modell} geraet={geraet} className="h-full w-full object-contain" />
          )
        )}
      </div>
      {zeigeBewegung && (
        <div
          className="mt-1 flex items-center justify-between gap-1"
          role="group"
          aria-label="Bewegung in vier Bildern"
        >
          {automatik && (
            <Pressable
              type="button"
              aria-label={phase == null ? "Bewegung anhalten" : "Bewegung abspielen"}
              className="flex h-11 min-w-11 items-center justify-center rounded-full bg-strong text-on-strong"
              onClick={() => (phase == null ? anhalten() : setPhase(null))}
            >
              {phase == null ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
            </Pressable>
          )}
          {[0, 1, 2, 3].map((n) => (
            <Pressable
              key={n}
              type="button"
              aria-label={`Bild ${n + 1} von 4 anzeigen`}
              aria-pressed={manuell === n}
              onClick={() => setPhase(n)}
              className={cn(
                "flex h-11 min-w-11 flex-1 items-center justify-center rounded-pill text-sm font-bold tabular-nums",
                manuell === n ? "bg-accent text-on-accent" : "bg-surface-2 text-fg",
              )}
            >
              {n === 0 ? "Start" : n === 3 ? "Ende" : n + 1}
            </Pressable>
          ))}
        </div>
      )}
      {geraet && (
        <div className="mt-1.5 flex items-center gap-2">
          {bewegt && (
            <Pressable
              type="button"
              onClick={() => setFoto(!foto)}
              className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill border-dick border-rand px-3 text-sm font-bold text-fg"
            >
              <RefreshCw size={15} aria-hidden />
              {foto ? "Bewegung" : "Gerät"}
            </Pressable>
          )}
          <p className="min-w-0 flex-1 text-sm leading-tight text-muted">
            {modell ? (
              <>
                <span className="font-bold text-fg">Life Fitness · {katalogNr(modell)}</span>
                <span className="block">{modell.label}</span>
              </>
            ) : (
              geraetName(geraet)
            )}
          </p>
        </div>
      )}
    </div>
  );
}

"use client";

import { useReducedMotion } from "framer-motion";
import { ChevronRight, Maximize2, Minimize2, Pause, Play } from "lucide-react";
import { useId, useRef, useState } from "react";
import { BewegungsBild } from "@/components/bewegung/BewegungsBild";
import { TechnikKarte } from "@/components/workout/TechnikKarte";
import { GeraetBild, useGeraetFoto } from "@/components/geraete/GeraetBild";
import { PhasenFigur } from "@/components/phasen/PhasenFigur";
import { Pressable } from "@/components/ui/pressable";
import { hatBewegung, imKreis, phasenPosition } from "@/lib/bewegung";
import { geraetName, geraetVon } from "@/lib/geraete";
import { LIFE_FITNESS, katalogNr, modellBild, modelleFuer, type Modell } from "@/lib/life-fitness";
import { figurFor } from "@/lib/phasen/figuren";
import type { Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

const alleModelle = LIFE_FITNESS.map((m) => m.key);

/** Foto und Bewegungsablauf bleiben gemeinsam sichtbar. Die Wahl betrifft nur
 * diese Ansicht und ändert weder Ausstattung noch Übung im laufenden Plan. */
interface GeraeteProps {
  ex: Exercise;
  modelle: Modell[];
  merker?: (modell: Modell) => React.ReactNode;
}

function Originalfoto({ ex, modelle, merker }: GeraeteProps) {
  const geraet = geraetVon(ex);
  const eigen = useGeraetFoto(geraet);
  const [index, waehle] = useState(0);
  const [gross, aufklappen] = useState(false);
  const beschreibung = useId();
  // Für eine pauschale Station außerhalb der Modellauswahl ein Beispiel
  // kennzeichnen. Keinen Studiobestand aus einer ähnlichen Übung ableiten.
  const beispiel =
    !modelle.length && geraet && !eigen ? modelleFuer(ex, alleModelle)[0] : undefined;
  const anzahl = modelle.length + Number(!!eigen);
  const stelle = index < anzahl ? index : 0;
  const modell = modelle[stelle] ?? beispiel;
  if (!geraet && !modell) return null;
  const src = modell ? modellBild(modell) : eigen;
  const name = modell?.label ?? (geraet ? geraetName(geraet) : ex.name);
  const quelle = modell
    ? `Life Fitness · ${katalogNr(modell)}`
    : eigen
      ? "Dein Studiofoto"
      : "Gerät";
  const aktion = gross ? "Verkleinern" : "Vergrößern";
  const foto = (
    <div
      data-testid="geraeteansicht"
      className="mb-2 flex items-center overflow-hidden rounded-inner border border-line bg-surface-1"
    >
      <Pressable
        type="button"
        aria-label="Gerät"
        aria-describedby={beschreibung}
        aria-expanded={gross}
        onClick={() => aufklappen(!gross)}
        className={cn(
          "flex min-w-0 flex-1 items-center text-left focus-visible:ring-inset",
          gross && "flex-col",
        )}
      >
        <span
          className={cn(
            "block shrink-0 overflow-hidden bg-white",
            gross ? "h-[min(42dvh,22rem)] w-full" : "h-[5.5rem] w-[30%]",
          )}
        >
          {src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="h-full w-full object-contain p-1"
              src={src}
              alt={`${modell ? "Originalfoto" : "Foto"} · ${name}`}
              draggable={false}
            />
          ) : (
            geraet && <GeraetBild geraet={geraet} className="object-contain" />
          )}
        </span>
        <span id={beschreibung} className="block w-full min-w-0 px-3 py-2 leading-tight">
          <span className="block text-xs font-semibold text-muted">
            {beispiel && "Beispiel · "}
            {quelle}
          </span>
          <span className="my-1 block break-words text-sm font-bold leading-tight text-fg">
            {name}
          </span>
          <span className="flex items-center gap-1 text-xs font-bold text-accent-ink">
            {gross ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}
            {aktion}
          </span>
        </span>
      </Pressable>
      {anzahl > 1 && (
        <Pressable
          type="button"
          className="flex min-h-12 min-w-12 flex-col items-center justify-center self-stretch border-l border-line-card text-xs font-bold text-accent-ink focus-visible:ring-inset"
          aria-label={`Nächstes Gerätefoto, aktuell ${stelle + 1} von ${anzahl}`}
          onClick={() => waehle((stelle + 1) % anzahl)}
        >
          <ChevronRight size={20} aria-hidden />
          <span aria-live="polite">
            {stelle + 1}/{anzahl}
          </span>
        </Pressable>
      )}
    </div>
  );
  return <>{foto}{modell && !beispiel && merker?.(modell)}</>;
}

export function UebungsBild({
  ex,
  modelle,
  merker,
  animation,
}: GeraeteProps & { animation: boolean }) {
  const reduziert = useReducedMotion();
  const bewegt = hatBewegung(ex.id);
  const bild = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<number | null>(null);
  const [gestartet, starte] = useState(false);
  const manuell = phase ?? (gestartet || (animation && !reduziert) ? undefined : 0);
  const kreis = imKreis(ex.id);
  const anhalten = () => {
    // Den aktuellen Zwischenstand bewahren, auch zwischen den vier Haltepunkten.
    const element = bild.current?.firstElementChild;
    const x = element ? parseFloat(getComputedStyle(element).backgroundPositionX) : 0;
    setPhase(Math.min(1, Math.max(0, (x || 0) / 100)) / phasenPosition(ex.id, 1));
  };
  return (
    <div className="mb-3">
      <Originalfoto ex={ex} modelle={modelle} merker={merker} />
      {!bewegt && !geraetVon(ex) && !modelle.length && (
        <div className="flex items-center gap-4 rounded-inner bg-surface-2 p-3">
          <div className="w-16 shrink-0" aria-hidden>
            <PhasenFigur figur={figurFor(ex)} color="var(--fg)" />
          </div>
          <span className="text-sm text-muted">Symbolbild · {ex.tag}</span>
        </div>
      )}
      {bewegt && (
        <>
          <div
            ref={bild}
            className="mx-auto aspect-bild w-full max-w-[46dvh] overflow-hidden rounded-card border-dick border-rand bg-surface-1"
          >
            <BewegungsBild
              id={ex.id}
              phase={manuell}
              manuellGestartet={gestartet}
              titel={manuell == null ? `Bewegung: ${ex.name}` : `${ex.name} · Bewegung angehalten`}
            />
          </div>
          <div
            className="mt-1 flex items-center justify-between gap-1"
            role="group"
            aria-label="Bewegung in vier Bildern"
          >
            <Pressable
              type="button"
              aria-label={manuell == null ? "Bewegung anhalten" : "Bewegung abspielen"}
              className="flex h-11 min-w-11 items-center justify-center rounded-full bg-strong text-on-strong"
              onClick={() => {
                if (manuell == null) anhalten();
                else {
                  starte(true);
                  setPhase(null);
                }
              }}
            >
              {manuell == null ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
            </Pressable>
            {[0, 1, 2, 3].map((n) => {
              const aktiv = manuell != null && Math.abs(manuell - n) < 0.001;
              return (
                <Pressable
                  key={n}
                  type="button"
                  aria-label={`Bild ${n + 1} von 4 anzeigen`}
                  aria-pressed={aktiv}
                  onClick={() => setPhase(n)}
                  className={cn(
                    "flex h-11 min-w-11 flex-1 items-center justify-center rounded-pill text-sm font-bold tabular-nums",
                    aktiv ? "bg-accent text-on-accent" : "bg-surface-2 text-fg",
                  )}
                >
                  {n === 0 ? "Start" : n === 3 && !kreis ? "Ende" : n + 1}
                </Pressable>
              );
            })}
          </div>
        </>
      )}
      <TechnikKarte ex={ex} />
    </div>
  );
}

"use client";

import { bewegungUrl, bildanzahl, imKreis, phasenPosition } from "@/lib/bewegung";
import { cn } from "@/lib/utils";

/**
 * Eine Übung aus einer Bildfolge mit vier manuellen Haltepunkten.
 * Bei Wiederholungen hin und zurück, bei Kreisbewegungen nur vorwärts (CSS
 * `.bewegung` und `.bewegung-kreis` in globals.css, kein JS-Timer). Eine
 * Datei statt vier, damit beim Phasenwechsel nichts nachlädt und nichts
 * flackert.
 *
 * `steht` hält Phase 1 (Figuren-Schalter aus, Übung erledigt); bei
 * reduzierter Bewegung hält das Stylesheet sie. Füllt seine Box, die das
 * Format der Bilder hat (`aspect-bild`). Ohne Bild rendert nichts, dann zeigt
 * der Aufrufer die Phasenfigur.
 */
export function BewegungsBild({
  id,
  klein,
  steht,
  manuellGestartet,
  phase,
  titel,
  className,
}: {
  /** Übungs- bzw. Drill-Id. */
  id: string;
  /** Kleine Datei (Kachel auf der Trainingskarte). */
  klein?: boolean;
  /** Nicht bewegen, Phase 1 zeigen. */
  steht?: boolean;
  /** Auch bei reduzierter Bewegung nur nach ausdrücklichem Antippen starten. */
  manuellGestartet?: boolean;
  /** Für die manuelle Einzelbildansicht, 0 bis 3. */
  phase?: number;
  /** Text für Screenreader; ohne Titel ist das Bild Schmuck. */
  titel?: string;
  className?: string;
}) {
  const url = bewegungUrl(id, klein);
  if (!url) return null;
  const anzahl = bildanzahl(id);
  return (
    <div
      role={titel ? "img" : undefined}
      aria-label={titel}
      aria-hidden={titel ? undefined : true}
      data-phasen={anzahl}
      className={cn(
        "bewegung h-full w-full",
        imKreis(id) && "bewegung-kreis",
        anzahl > 4 && "bewegung-fein",
        manuellGestartet && "bewegung-auf-wunsch",
        (steht || phase != null) && "bewegung-steht",
        className,
      )}
      style={{
        backgroundImage: `url("${url}")`,
        backgroundSize: `${anzahl * 100}% 100%`,
        backgroundPosition: phase == null ? undefined : `${phasenPosition(id, phase) * 100}% 0`,
      }}
    />
  );
}

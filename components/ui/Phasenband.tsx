"use client";

import { useEffect, useRef, useState } from "react";
import { PhasenFigur } from "@/components/phasen/PhasenFigur";
import type { Kader, KaderGruppe } from "@/lib/phasen/band";
import { cn } from "@/lib/utils";

/**
 * Das Phasenband — die Einheit als Streifen (Signatur). Jeder Arbeitssatz
 * ein Segment: Breite ∝ Wiederholungen (flex-grow), erledigt = Füllung in der
 * Regionsfarbe (Höhe = Leistung/Rekord, im hero mit Figur), aktiv = Rand +
 * Figur, offen = Raster + Tönung der Region und Basislinie (Scheibenfarbe der
 * geplanten Last). Gruppen trennt eine Fuge; Nummern nur ab Mindestbreite.
 *
 * Motion: die Füllung kriecht nicht — sie steht hart im Moment des Eintrags;
 * dieses Band rendert reine Zustände. live/punkt sind konstante Segmente
 * (Trainingskopf bzw. Kompakt-Anzeigen).
 */

export type PhasenbandGroesse = "hero" | "zeile" | "mini" | "live" | "punkt";

/** Look „spotter“: das Band zeigt Daten — eine Farbe (Blau) für alle
 *  Regionen; die Region steht als Kachel und Wort an anderer Stelle. */
const FARBE = "var(--info)";

const HOEHE: Record<PhasenbandGroesse, number> = {
  hero: 64,
  zeile: 28,
  mini: 24,
  live: 14,
  punkt: 12,
};

/** Fadenraster wie im Handoff: repeating-linear-gradient als Rasterlinien
 *  (technisches Raster, kein Farbverlauf — die Referenz zeichnet es so). */
const RASTER_BG = {
  backgroundImage:
    "repeating-linear-gradient(to right, var(--line-card) 0, var(--line-card) 0.5px, transparent 0.5px, transparent 9px)," +
    "repeating-linear-gradient(to bottom, var(--line-card) 0, var(--line-card) 0.5px, transparent 0.5px, transparent 9px)",
} as const;

const IWF_VAR: Record<string, string> = {
  rot: "var(--iwf-rot)",
  blau: "var(--iwf-blau)",
  gelb: "var(--iwf-gelb)",
  gruen: "var(--iwf-gruen)",
};

/** Ab dieser Kaderbreite (px) passt die Nummer „01“ ohne Anschnitt. */
const NUMMER_AB_PX = 20;

function KaderZelle({
  kader,
  gruppe,
  nummer,
  groesse,
  zoetropOn,
  mitNummer,
}: {
  kader: Kader;
  gruppe: KaderGruppe;
  nummer: number;
  groesse: PhasenbandGroesse;
  zoetropOn?: boolean;
  /** Nummern nur, wenn der schmalste Kader breit genug ist. */
  mitNummer?: boolean;
}) {
  const h = HOEHE[groesse];
  const hero = groesse === "hero";
  const kompakt = groesse === "live" || groesse === "punkt";
  const aktiv = kader.status === "aktiv";
  const belichtet = kader.status === "belichtet";

  // Kompakt (Trainingskopf): konstante Segmente in der Regionsfarbe —
  // erledigt gefüllt, der offene Satz als kräftiger Rand, der Rest als Linie.
  if (kompakt) {
    return (
      <div
        className={cn(
          "rounded-xs",
          belichtet ? "" : aktiv ? "border-2" : "border border-line",
        )}
        style={{
          flex: `${kader.widthReps} 1 0%`,
          height: h,
          ...(belichtet
            ? { backgroundColor: FARBE }
            : aktiv
              ? { borderColor: FARBE }
              : undefined),
        }}
      />
    );
  }

  return (
    <div
      className={cn(
        // Kader sind Filmbilder: kleine Ecke (xs), nie Pille — bei 64 px Höhe
        // und schmalen Kadern würde der Pillen-Radius aus jedem Bild ein
        // Stadion machen.
        "relative overflow-hidden rounded-xs border",
        aktiv ? "border-accent-ink" : "border-line-card",
      )}
      style={{
        flex: `${kader.widthReps} 1 0%`,
        height: h,
        ...(belichtet ? undefined : RASTER_BG),
      }}
    >
      {belichtet && (
        <>
          <div
            className="absolute inset-x-0 bottom-0"
            style={{
              height: `${Math.round(kader.fillRatio * 100)}%`,
              backgroundColor: FARBE,
            }}
          />
          {hero && (
            <div className="absolute inset-x-0" style={{ bottom: 2, height: "56%" }}>
              <PhasenFigur figur={gruppe.figur} mode="freeze" color="var(--card)" unten />
            </div>
          )}
        </>
      )}
      {aktiv && hero && (
        <div className="absolute inset-x-0" style={{ bottom: 2, height: "80%" }}>
          <PhasenFigur
            figur={gruppe.figur}
            mode="zoetrop"
            color="var(--accent)"
            zoetropOn={zoetropOn}
            unten
          />
        </div>
      )}
      {!belichtet && !aktiv && (
        <>
          {/* Regions-Tönung des GEPLANTEN Kaders (nur bandOfPlanned setzt
              fillRatio bei „offen“, Höhe = Intensitätsklasse des Musters):
              die farbige Skyline des alten Etappen-Profils, im Rahmen des
              Filmstreifens. Feste Deckung — Fläche, kein Verlauf; das
              Raster darunter und die Kadernummer bleiben lesbar. Statisch:
              die Regel „Füllung nur im Commit“ betrifft die Tinte, nicht
              diese Tönung. */}
          {kader.fillRatio > 0 && (
            <div
              className="absolute inset-x-0 bottom-0"
              style={{
                height: `${Math.round(kader.fillRatio * 100)}%`,
                opacity: 0.38,
                backgroundColor: FARBE,
              }}
            />
          )}
          {/* Basislinie: IWF-Scheibenfarbe der (geplanten) Last; ohne Last
              die Regionsfarbe — das tote Einheitsgrau von vorher war nur
              der var(--fg)-Fallback, weil nie eine Farbe ankam. */}
          <div
            className="absolute inset-x-0 bottom-0"
            style={{
              height: 3,
              opacity: 0.7,
              backgroundColor: kader.iwf ? IWF_VAR[kader.iwf] : FARBE,
            }}
          />
        </>
      )}
      {hero && mitNummer && (
        <span
          className={cn(
            "absolute font-mono text-5xs tabular-nums",
            aktiv ? "font-semibold text-accent-ink" : "text-muted",
          )}
          style={{ top: 3, left: 4 }}
        >
          {String(nummer).padStart(2, "0")}
        </span>
      )}
    </div>
  );
}

export function Phasenband({
  gruppen,
  groesse = "hero",
  zoetropOn = true,
  className,
}: {
  gruppen: KaderGruppe[];
  groesse?: PhasenbandGroesse;
  /** Zoetrop-Gate für den aktiven Hero-Kader (settings.zoetrope). */
  zoetropOn?: boolean;
  className?: string;
}) {
  const kompakt = groesse === "live" || groesse === "punkt";
  const hero = groesse === "hero";
  // Kadernummern nur ab Mindestbreite: Breite messen, schmalsten Kader
  // ausrechnen (flex-grow ∝ widthReps, abzüglich Fugen) — sonst stehen
  // angeschnittene „0“ in jedem Bild.
  const ref = useRef<HTMLDivElement | null>(null);
  const [breite, setBreite] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || !hero) return;
    const ro = new ResizeObserver(([eintrag]) => {
      setBreite(eintrag.borderBoxSize?.[0]?.inlineSize ?? eintrag.contentRect.width);
    });
    ro.observe(el, { box: "border-box" });
    return () => ro.disconnect();
  }, [hero]);
  const alle = gruppen.flatMap((g) => g.kader);
  const summe = alle.reduce((a, k) => a + k.widthReps, 0);
  const schmalster = alle.reduce((a, k) => Math.min(a, k.widthReps), Infinity);
  const fugen = Math.max(0, alle.length - 1) * 4 + Math.max(0, gruppen.length - 1) * 5;
  const mitNummer =
    hero && breite > 0 && summe > 0 && ((breite - fugen) * schmalster) / summe >= NUMMER_AB_PX;
  let nummer = 0;
  return (
    <div
      ref={ref}
      className={cn("flex items-stretch", kompakt ? "gap-0.5" : "gap-1", className)}
      aria-hidden="true"
    >
      {gruppen.map((g, gi) => (
        <div key={g.itemId} className={cn("contents")}>
          {gi > 0 && (
            <div
              className="self-stretch bg-line-card"
              style={{ width: 1, marginTop: kompakt ? 2 : 6, marginBottom: kompakt ? 2 : 6 }}
            />
          )}
          {g.kader.map((k) => {
            nummer += 1;
            return (
              <KaderZelle
                key={k.key}
                kader={k}
                gruppe={g}
                nummer={nummer}
                groesse={groesse}
                zoetropOn={zoetropOn}
                mitNummer={mitNummer}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

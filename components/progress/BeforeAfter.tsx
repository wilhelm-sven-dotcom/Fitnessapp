"use client";

import { useRef, useState } from "react";
import { PhotoImg } from "@/components/progress/PhotoImg";

/**
 * Vorher/Nachher-Vergleich: das Nachher-Bild liegt unten, das Vorher-Bild
 * darüber und wird per clip-path am Schieber beschnitten. Gesteuert über
 * Pointer-Events direkt auf der Fläche (Tippen ODER Ziehen setzt die
 * Trennlinie). Für Fotos unterschiedlicher Formate bleibt der Ausschnitt
 * vollständig sichtbar. Die Tastatur erreicht auch die beiden Endpunkte.
 */
export function BeforeAfter({
  beforeId,
  afterId,
  beforeLabel,
  afterLabel,
}: {
  beforeId: string;
  afterId: string;
  beforeLabel: string;
  afterLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pct, setPct] = useState(50);

  const setFromClientX = (clientX: number) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const p = ((clientX - r.left) / r.width) * 100;
    setPct(Math.min(100, Math.max(0, p)));
  };

  return (
    <div
      ref={ref}
      className="relative w-full touch-pan-y select-none overflow-hidden rounded-card border border-line bg-surface-2 focus-visible:ring-2 focus-visible:ring-fokus"
      style={{ paddingTop: "125%" }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.buttons > 0) setFromClientX(e.clientX);
      }}
      role="slider"
      tabIndex={0}
      onKeyDown={(e) => {
        const links = e.key === "ArrowLeft" || e.key === "ArrowDown";
        const rechts = e.key === "ArrowRight" || e.key === "ArrowUp";
        if (!links && !rechts && e.key !== "Home" && e.key !== "End") return;
        e.preventDefault();
        setPct((n) =>
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? 100
              : Math.min(100, Math.max(0, n + (links ? -5 : 5))),
        );
      }}
      aria-label="Vorher-Nachher-Vergleich"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-valuetext={`${Math.round(pct)} Prozent von Bild A, ${100 - Math.round(pct)} Prozent von Bild B`}
    >
      {/* Nachher (volle Fläche) */}
      <div className="absolute inset-0">
        <PhotoImg id={afterId} className="pointer-events-none h-full w-full object-contain" />
      </div>
      {/* Vorher — bis zur Trennlinie sichtbar */}
      <div
        className="absolute inset-0 bg-surface-2"
        style={{ clipPath: `inset(0 ${100 - pct}% 0 0)` }}
      >
        <PhotoImg id={beforeId} className="pointer-events-none h-full w-full object-contain" />
      </div>
      {/* Trennlinie + Griff */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0"
        style={{ left: `${pct}%`, transform: "translateX(-50%)" }}
      >
        <div className="h-full w-0.5 bg-strong opacity-90" />
        <div
          className="absolute top-1/2 flex h-8 w-8 items-center justify-center rounded-pill bg-strong"
          style={{ left: "50%", transform: "translate(-50%, -50%)" }}
        >
          <span className="font-mono text-xs font-bold text-on-strong">⇄</span>
        </div>
      </div>
      {/* Labels */}
      <span
        className="absolute left-2 top-2 rounded-pill px-2 py-1 font-mono text-xs text-fg"
        style={{ background: "var(--glass)" }}
      >
        {beforeLabel}
      </span>
      <span
        className="absolute right-2 top-2 rounded-pill px-2 py-1 font-mono text-xs text-fg"
        style={{ background: "var(--glass)" }}
      >
        {afterLabel}
      </span>
    </div>
  );
}

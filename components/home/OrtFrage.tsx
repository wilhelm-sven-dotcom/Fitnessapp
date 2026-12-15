"use client";

import { Pressable } from "@/components/ui/pressable";
import { PressableLink } from "@/components/ui/PressableLink";
import { momentUrl } from "@/lib/momente";
import { istModell } from "@/lib/life-fitness";
import { geraeteLabels, hasFuer, ortMuster } from "@/lib/orte";
import { availableExercises } from "@/lib/today-session";
import type { Exercise, GymProfile } from "@/lib/types";
import { eineJeBewegung } from "@/lib/varianten";

/**
 * Die Kacheln zu „Wo trainierst du heute?“ (die Frage selbst ist der Titel
 * der Heute-Seite). Steht beim ersten Öffnen des Tages statt der Einheit,
 * sobald es zwei oder mehr Orte gibt. Erst der Tipp löst die Komposition
 * aus: so plant ATLAS nie eine Einheit für den falschen Ort (jede
 * Komposition ist eine volle Opus-Runde).
 */
export function OrtFrage({
  gyms,
  zuletztId,
  allLib,
  disabled,
  onWaehle,
}: {
  gyms: GymProfile[];
  /** Zuletzt genutzter Ort — bekommt die Marke „zuletzt“. */
  zuletztId?: string;
  allLib: Exercise[];
  disabled: readonly string[];
  onWaehle: (id: string) => void;
}) {
  return (
    <div className="mb-4">
      <div className="grid grid-cols-2 gap-2">
        {gyms.map((g) => {
          const has = hasFuer(g);
          const zahl = eineJeBewegung(availableExercises(allLib, has, disabled), { equip: g.equip }).length;
          const anzahlLF = g.equip.filter(istModell).length;
          const modelle = `${anzahlLF} ${anzahlLF === 1 ? "Gerät" : "Geräte"}`;
          const labels = geraeteLabels(g.equip);
          const geraete = labels.length > 2
            ? `${labels.slice(0, 2).join(" · ")} · +${labels.length - 2}`
            : labels.join(" · ") || "Ohne Geräte";
          return (
            <Pressable
              key={g.id}
              onClick={() => onWaehle(g.id)}
              className="flex min-h-11 min-w-0 flex-col items-start rounded-card border-dick border-rand bg-surface-1 p-4 text-left shadow-hart-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
            >
              {/* Ort mit Maschinen oder Kabelzug zeigt das Studio, sonst die
                  Ecke zuhause (gilt auch für eigene Orte). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={momentUrl(ortMuster(g) === "vpull" ? "ort-studio" : "ort-zuhause", true)}
                alt=""
                aria-hidden
                draggable={false}
                className="aspect-bild w-full rounded-inner object-cover"
              />
              <span className="mt-2 max-w-full break-words font-display text-xl font-extrabold leading-tight text-fg">
                {g.name}
              </span>
              <span className="mt-1 max-w-full break-words text-sm tabular-nums text-muted">
                {zahl} {zahl === 1 ? "Kraftübung" : "Kraftübungen"}
                {g.id === zuletztId && <span className="font-semibold text-fg"> · zuletzt</span>}
              </span>
              <span className="mt-0.5 max-w-full break-words text-sm leading-snug text-muted">
                {g.nurLifeFitness
                  ? `Nur Life Fitness · ${modelle}`
                  : anzahlLF ? `${modelle} von Life Fitness` : geraete}
              </span>
            </Pressable>
          );
        })}
      </div>
      <PressableLink
        href="/settings"
        className="mt-2 inline-flex min-h-11 items-center rounded-pill text-sm font-semibold text-fg underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
      >
        Orte & Geräte bearbeiten
      </PressableLink>
    </div>
  );
}

"use client";

import { Activity, Check, ChevronRight, RotateCcw } from "lucide-react";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { BEINE, type Erholung, type ErholungsWahl, type MuskelStatus } from "@/lib/erholung";
import type { Muscle } from "@/lib/types";
import { cn } from "@/lib/utils";
import { MUSCLE_LABEL } from "@/lib/volume";

const gruppen: { name: string; muskeln: readonly Muscle[] }[] = [
  { name: "Beine", muskeln: BEINE },
  { name: "Oberkörper", muskeln: ["chest", "back", "shoulders", "biceps", "triceps", "forearms"] },
  { name: "Rumpf", muskeln: ["core"] },
];

function zusammenfassung(muskeln: Muscle[]) {
  const namen = gruppen.flatMap((gruppe) =>
    gruppe.muskeln.length > 1 && gruppe.muskeln.every((m) => muskeln.includes(m))
      ? [gruppe.name]
      : gruppe.muskeln.filter((m) => muskeln.includes(m)).map((m) => MUSCLE_LABEL[m]),
  );
  return namen.length > 2
    ? `${namen.slice(0, 2).join(", ")} + ${namen.length - 2}`
    : namen.join(", ");
}

interface Props {
  erholung: Erholung;
  onChange: (wahl: ErholungsWahl) => void;
  disabled?: boolean;
  kompakt?: boolean;
}

export function MuskelErholung({ erholung, onChange, disabled = false, kompakt = false }: Props) {
  const id = useId();
  const [offen, setOffen] = useState(false);
  const [entwurf, setEntwurf] = useState<ErholungsWahl>({});
  const wahl = disabled ? erholung.wahl : entwurf;
  const geaendert = erholung.muskeln.some(({ muscle }) => wahl[muscle] !== erholung.wahl[muscle]);
  const geschont = (m: MuskelStatus) =>
    wahl[m.muscle] ? wahl[m.muscle] === "schonen" : m.automatisch;
  const auswahl = erholung.muskeln.filter(geschont).map((m) => m.muscle);
  const vorschau = erholung.schonen.length
    ? `Heute schonen · ${zusammenfassung(erholung.schonen)}`
    : erholung.bereit.length
      ? `Freigegeben · ${zusammenfassung(erholung.bereit)}`
      : "Keine Schonung vorgeschlagen";

  function waehle(muskeln: MuskelStatus[], schonen: boolean) {
    const neu = { ...wahl };
    for (const m of muskeln) {
      // Eine ausdrücklich gewählte Region bleibt auch dann bis heute Abend
      // geschont, wenn der automatische Vorschlag für einzelne Muskeln ausläuft.
      if (schonen && muskeln.length > 1) neu[m.muscle] = "schonen";
      else if (schonen === m.automatisch) delete neu[m.muscle];
      else neu[m.muscle] = schonen ? "schonen" : "bereit";
    }
    setEntwurf(neu);
  }

  const schliessen = () => setOffen(false);
  const footer = (
    <div className="space-y-2">
      {!disabled && (
        <div className="flex items-center justify-between gap-2">
          <p role="status" className="text-sm font-bold text-fg">
            {auswahl.length ? `Schonung · ${zusammenfassung(auswahl)}` : "Keine Schonung gewählt"}
          </p>
          <Button
            type="button"
            variant="ghost"
            disabled={!Object.keys(wahl).length}
            className="shrink-0 px-2 text-sm"
            onClick={() => setEntwurf({})}
          >
            <RotateCcw size={15} aria-hidden /> Automatik
          </Button>
        </div>
      )}
      <Button
        full
        type="button"
        variant={geaendert ? "primary" : "secondary"}
        onClick={() => {
          if (geaendert) onChange(wahl);
          schliessen();
        }}
      >
        {geaendert ? "Heutigen Plan aktualisieren" : "Schließen"}
      </Button>
    </div>
  );

  return (
    <>
      <Pressable
        type="button"
        data-testid="muskel-erholung"
        aria-label="Muskelerholung"
        aria-describedby={id}
        aria-haspopup="dialog"
        aria-expanded={offen}
        className={
          kompakt
            ? "flex min-h-14 w-full min-w-0 flex-col items-start justify-start gap-1 px-3 py-2.5 text-left focus-visible:ring-inset"
            : "mb-3 flex min-h-12 w-full items-center gap-3 rounded-inner border border-line bg-surface-1 px-3 py-2 text-left"
        }
        onClick={() => {
          setEntwurf(erholung.wahl);
          setOffen(true);
        }}
      >
        {kompakt ? (
          <>
            <span className="flex w-full items-center gap-1.5 font-display text-sm font-extrabold leading-tight">
              <Activity aria-hidden size={16} className="shrink-0 text-accent-ink" /> Muskeln
              <ChevronRight className="ml-auto shrink-0 text-muted" size={16} aria-hidden />
            </span>
            <span id={id} className="text-xs leading-snug text-muted">
              {erholung.schonen.length || erholung.bereit.length ? vorschau : "Keine Schonung"}
            </span>
          </>
        ) : (
          <>
            <span
              className={cn(
                "grid h-8 w-8 shrink-0 place-items-center rounded-kachel border-dick border-rand",
                erholung.schonen.length ? "bg-sonne text-sonne-auf" : "bg-surface-2 text-fg",
              )}
            >
              <Activity size={18} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display font-extrabold leading-tight text-fg">
                Muskelerholung
              </span>
              <span id={id} className="block text-sm leading-snug text-muted">
                {vorschau}
              </span>
            </span>
            <ChevronRight className="shrink-0 text-muted" size={18} aria-hidden />
          </>
        )}
      </Pressable>

      {/* Auch im Check-in über dem vorhandenen Blatt und außerhalb seines Scrollbereichs öffnen. */}
      {typeof document !== "undefined" &&
        createPortal(
          <Sheet open={offen} onClose={schliessen} title="Muskelerholung" footer={footer}>
            <p className="text-sm leading-relaxed text-fg">
              {disabled
                ? "Während der Einheit kannst du die Auswahl nur ansehen."
                : "Markiere die Muskeln, die du heute schonen möchtest. Fühlst du dich wieder fit, entferne den Haken. Morgen gilt wieder die Automatik."}
            </p>
            <details className="mt-1 text-sm leading-relaxed text-muted">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
                Wie entsteht die Empfehlung?
              </summary>
              <p>
                Ab drei normalen Arbeitssätzen schlägt die App Schonung vor. Sätze mit wenig Reserve
                zählen stärker, lockere Sätze und mitarbeitende Muskeln jeweils halb. Nach 24
                Stunden nimmt der Einfluss ab, nach 72 Stunden entfällt er.
              </p>
              <p className="mt-2">
                Bei intensiven Läufen, Radfahrten oder Intervallen ab 20 Minuten schlägt die App für
                24 Stunden Beinschonung vor. Deine Verletzungseinstellungen gelten weiterhin.
              </p>
            </details>

            {gruppen.map(({ name, muskeln }) => {
              const liste = erholung.muskeln.filter((m) => muskeln.includes(m.muscle));
              const alle = liste.every(geschont);
              const gemeinsam =
                liste.length > 1 && liste.every((m) => m.grund === liste[0].grund)
                  ? liste[0].grund
                  : "";
              return (
                <section key={name} className="mt-2">
                  <div className="flex min-h-11 items-center justify-between gap-2">
                    <h4 className="font-display text-lg font-extrabold">{name}</h4>
                    {!disabled && liste.length > 1 && (
                      <Pressable
                        type="button"
                        aria-label={`${name} ${alle ? "freigeben" : "schonen"}`}
                        className="min-h-11 rounded-pill px-2 text-sm font-bold text-accent-ink"
                        onClick={() => waehle(liste, !alle)}
                      >
                        {alle ? "Alle freigeben" : "Alle schonen"}
                      </Pressable>
                    )}
                  </div>
                  {gemeinsam && (
                    <p className="mb-2 text-sm leading-snug text-muted" id={`${id}-${name}`}>
                      {gemeinsam}
                    </p>
                  )}
                  <div className="divide-y divide-line-card rounded-inner border border-line-card">
                    {liste.map((m) => {
                      const aktiv = geschont(m);
                      const label = MUSCLE_LABEL[m.muscle];
                      const hinweis = wahl[m.muscle]
                        ? aktiv
                          ? "Deine Wahl"
                          : "Freigegeben"
                        : m.automatisch
                          ? "Vorschlag"
                          : "";
                      return (
                        <Pressable
                          key={m.muscle}
                          type="button"
                          disabled={disabled}
                          aria-pressed={aktiv}
                          aria-label={`${label} schonen`}
                          aria-describedby={
                            `${id}-${m.muscle}` + (gemeinsam ? ` ${id}-${name}` : "")
                          }
                          onClick={() => waehle([m], !aktiv)}
                          className="flex min-h-12 w-full items-center gap-3 rounded-inner px-3 py-2 text-left"
                        >
                          <span
                            className={cn(
                              "grid h-6 w-6 shrink-0 place-items-center rounded-kachel border-dick border-rand",
                              aktiv ? "bg-accent text-on-accent" : "bg-surface-1",
                            )}
                          >
                            {aktiv && <Check size={16} strokeWidth={3} aria-hidden />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="font-semibold text-fg">{label}</span>
                            <span id={`${id}-${m.muscle}`} className="text-sm leading-snug">
                              {hinweis && (
                                <span className="ml-2 font-semibold text-accent-ink">
                                  {hinweis}
                                </span>
                              )}
                              {m.grund && !gemeinsam && (
                                <span className="mt-0.5 block text-muted">{m.grund}</span>
                              )}
                            </span>
                          </span>
                        </Pressable>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </Sheet>,
          document.body,
        )}
    </>
  );
}

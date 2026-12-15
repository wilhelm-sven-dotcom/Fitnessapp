"use client";

import { Mic } from "lucide-react";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import { fmtGewicht } from "@/lib/format";
import { satzDiktat, type DiktatWerte } from "@/lib/satzdiktat";

/** Die Gerätetastatur übernimmt die Spracheingabe. Die App hat keinen
 * Mikrofonzugriff und verwirft den Diktattext beim Schließen des Blattes. */
export function SatzDiktat({
  uebung,
  satz,
  gewichtNoetig,
  jeHantel,
  eintragen,
}: {
  uebung: string;
  satz: string;
  gewichtNoetig: boolean;
  jeHantel: boolean;
  eintragen: (werte: DiktatWerte) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const ausloeser = useRef<HTMLButtonElement | null>(null);
  const hinweis = useId();
  const werte = text && satzDiktat(text, gewichtNoetig, jeHantel);
  const beispiel = jeHantel
    ? "10 Wiederholungen mit 12,5 Kilo je Hantel"
    : gewichtNoetig
      ? "10 Wiederholungen mit 60 Kilo"
      : "10 Wiederholungen";
  const abbrechen = () => {
    setText(null);
    ausloeser.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        className="min-w-14 shrink-0 flex-col gap-0.5 rounded-card px-2 py-1 text-xs"
        aria-label="Satz diktieren"
        aria-haspopup="dialog"
        onClick={(event) => {
          ausloeser.current = event.currentTarget;
          setText("");
        }}
      >
        <Mic size={20} aria-hidden />
        Diktat
      </Button>
      {text != null &&
        createPortal(
          <Sheet open title="Satz diktieren" onClose={abbrechen}>
            <div className="space-y-3">
              <p className="font-bold">
                {uebung} · {satz}
              </p>
              <p id={hinweis} className="text-sm leading-snug text-muted">
                Tippe auf das Mikrofon deiner Tastatur und sag zum Beispiel „{beispiel}“. Du kannst
                den Text auch tippen und korrigieren.
              </p>
              <textarea
                autoFocus
                lang="de"
                rows={2}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="done"
                placeholder={beispiel}
                aria-label="Wiederholungen und Gewicht diktieren oder tippen"
                aria-describedby={hinweis}
                value={text}
                onChange={(e) => setText(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    e.currentTarget.blur();
                  }
                }}
                // Das separate Blatt liegt über dem Dock. Beim Schließen
                // soll sein Auslöser weiterhin sichtbar und fokussierbar sein.
                onFocus={(e) => e.stopPropagation()}
                className="block w-full resize-none rounded-inner border-dick border-rand bg-surface-1 px-3 py-2 text-base text-fg placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-fokus"
              />
              <div role="status" className="rounded-inner bg-surface-2 px-3 py-2 text-sm">
                {werte ? (
                  <p className="font-bold tabular-nums">
                    {werte.reps} Wdh
                    {werte.weight &&
                      ` · ${fmtGewicht(werte.weight)} kg${jeHantel ? " je Hantel" : ""}`}
                  </p>
                ) : text.trim() ? (
                  gewichtNoetig ? (
                    "Nenne die Wiederholungen und das Gewicht mit der Einheit Kilo für genau einen Satz."
                  ) : (
                    "Nenne die Anzahl mit dem Wort Wiederholungen für genau einen Satz."
                  )
                ) : (
                  "Prüfe die erkannten Werte vor dem Eintragen."
                )}
              </div>
              <Button
                type="button"
                full
                disabled={!werte}
                onClick={() => {
                  if (!werte) return;
                  setText(null);
                  eintragen(werte);
                }}
              >
                Satz bestätigen und eintragen
              </Button>
              <p className="text-xs text-muted">
                Die App speichert nur die bestätigten Werte. Für das Diktat gelten die Einstellungen
                deiner Tastatur.
              </p>
            </div>
          </Sheet>,
          document.body,
        )}
    </>
  );
}

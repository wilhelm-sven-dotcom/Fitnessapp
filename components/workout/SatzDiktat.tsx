"use client";

import { Mic, Watch } from "lucide-react";
import { useWatchSatz, WatchEinrichtung } from "./WatchEmpfang";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import { fmtGewicht } from "@/lib/format";
import { satzDiktat, type DiktatWerte } from "@/lib/satzdiktat";
import { hoereEinenSatz, sprachErkennung } from "@/lib/voice";

/** Das Browser-Mikrofon beginnt nur nach gesondertem Tipp. Diktat oder
 * Eingabe bleiben bis zur Bestätigung ein flüchtiger Entwurf. */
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
  const [hoert, setHoert] = useState(false);
  const [fehler, setFehler] = useState(false);
  const [vonUhr, setVonUhr] = useState(false);
  const watch = useWatchSatz(vorschlag => {
    // Keinen gerade bearbeiteten Satz oder offenen Dialog verdrängen.
    if (text !== null || document.querySelector('[role="dialog"]') ||
        document.activeElement?.matches("textarea, input, [contenteditable=true]")) return false;
    setFehler(false);
    setVonUhr(true);
    setText(vorschlag);
    return true;
  });
  const mikro = useRef<(() => void) | null>(null);
  const unterstuetzt = text !== null && !!sprachErkennung();
  useEffect(() => () => mikro.current?.(), []);
  const stoppen = () => {
    mikro.current?.();
    mikro.current = null;
    setHoert(false);
  };
  const sprechen = () => {
    if (hoert) return stoppen();
    setFehler(false);
    setHoert(true);
    try {
      mikro.current = hoereEinenSatz(resultat => {
        setHoert(false);
        if (resultat) setText(resultat);
        else setFehler(true);
      });
    } catch {
      setHoert(false);
      setFehler(true);
    }
  };
  const ausloeser = useRef<HTMLButtonElement | null>(null);
  const hinweis = useId();
  const werte = text && satzDiktat(text, gewichtNoetig, jeHantel);
  const beispiel = jeHantel
    ? "10 Wiederholungen mit 12,5 Kilo je Hantel"
    : gewichtNoetig
      ? "10 Wiederholungen mit 60 Kilo"
      : "10 Wiederholungen";
  const abbrechen = () => {
    stoppen();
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
          setVonUhr(false);
          setFehler(false);
          setText("");
        }}
      >
        {watch === "an" ? <Watch size={20} aria-hidden /> : <Mic size={20} aria-hidden />}
        Diktat
      </Button>
      {text != null &&
        createPortal(
          <Sheet open title={vonUhr ? "Satz von der Uhr" : "Satz diktieren"} onClose={abbrechen}>
            <div className="space-y-3">
              <p className="font-bold">
                {uebung} · {satz}
              </p>
              <p id={hinweis} className="text-sm leading-snug text-muted">
                {vonUhr
                  ? "Prüfe Übung und Werte. Erst nach deiner Bestätigung zählt der Satz."
                  : <>Sag zum Beispiel „{beispiel}“. Du kannst auch tippen oder das Mikrofon deiner Tastatur nutzen.</>}
              </p>
              {unterstuetzt && !vonUhr && (
                <div className="space-y-1.5">
                  <p className="text-xs leading-snug text-muted" id={hinweis + "-mikro"}>
                    Bei „Jetzt sprechen“ kann dein Browser die Aufnahme an seinen Sprachdienst senden.
                  </p>
                  <Button type="button" full variant="secondary" onClick={sprechen}
                    aria-describedby={hinweis + "-mikro"}>
                    <Mic size={18} aria-hidden /> {hoert ? "Zuhören abbrechen" : "Jetzt sprechen"}
                  </Button>
                </div>
              )}
              <textarea
                autoFocus={!unterstuetzt && !vonUhr}
                readOnly={hoert}
                lang="de"
                rows={2}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="done"
                placeholder={beispiel}
                aria-label="Wiederholungen und Gewicht diktieren oder tippen"
                aria-describedby={hinweis}
                value={text}
                onChange={(e) => {
                  setFehler(false);
                  setText(e.currentTarget.value);
                }}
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
                {hoert ? "Ich höre zu …" : fehler ? (
                  "Kein Diktat erkannt. Versuche es erneut oder nutze deine Tastatur."
                ) : werte ? (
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
                disabled={!werte || hoert || fehler}
                onClick={() => {
                  if (!werte || hoert || fehler) return;
                  setText(null);
                  eintragen(werte);
                }}
              >
                Satz bestätigen und eintragen
              </Button>
              <p className="text-xs text-muted">
                Die App speichert nur die bestätigten Werte.
              </p>
              {!vonUhr && <WatchEinrichtung />}
            </div>
          </Sheet>,
          document.body,
        )}
    </>
  );
}

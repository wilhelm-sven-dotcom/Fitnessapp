"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { healthVorschlag, leseHealthDatei, type HealthAuszug } from "@/lib/apple-health";
import { appleHealth, istIPhoneApp } from "@/lib/ios";
import { todayKey } from "@/lib/session-model";

function zeit(min: number) {
  return `${Math.floor(min / 60)} Std. ${min % 60} Min.`;
}

/** Datei und Puls-/Aktivitätsmesswerte dürfen den Check-in nicht verlassen.
 * Nur der Nutzer kann nach Sichtung eine vorgeschlagene Stufe setzen. */
export function HealthImport({
  onWahl,
}: {
  onWahl: (aenderung: { sleep?: 1; energy?: 1 }) => void;
}) {
  const feld = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [stand, setStand] = useState<number | "health" | null>(null);
  const [daten, setDaten] = useState<HealthAuszug | null>(null);
  const [fehler, setFehler] = useState("");
  const [direkt, setDirekt] = useState(false);
  useEffect(() => {
    setDirekt(istIPhoneApp());
    return () => controller.current?.abort();
  }, []);

  function zurueck() {
    controller.current?.abort();
    setStand(null);
    setDaten(null);
    setFehler("");
  }

  async function abrufen() {
    if (!direkt || stand != null || !istIPhoneApp()) return;
    zurueck();
    const ctrl = new AbortController();
    controller.current = ctrl;
    setStand("health");
    try {
      const werte = await appleHealth();
      if (ctrl.signal.aborted) return;
      if (werte.datum !== todayKey()) throw new Error();
      setDaten(werte);
    } catch {
      if (!ctrl.signal.aborted)
        setFehler("Keine aktuellen Werte übernommen. Du kannst den Check-in selbst ausfüllen.");
    } finally {
      if (!ctrl.signal.aborted) setStand(null);
    }
  }

  async function lies(datei: File) {
    zurueck();
    const ctrl = new AbortController();
    controller.current = ctrl;
    setStand(0);
    try {
      const werte = await leseHealthDatei(datei, new Date(), {
        signal: ctrl.signal,
        fortschritt: (v) => {
          if (!ctrl.signal.aborted) setStand(v);
        },
      });
      if (!ctrl.signal.aborted) setDaten(werte);
    } catch (e) {
      if (!ctrl.signal.aborted)
        setFehler(
          e instanceof Error && !(e instanceof DOMException) ? e.message : "Datei nicht lesbar.",
        );
    } finally {
      if (!ctrl.signal.aborted) setStand(null);
    }
  }

  const vorschlag = daten && healthVorschlag(daten);
  const h = daten?.datum === todayKey() ? daten : null;
  const hinweis =
    vorschlag &&
    [
      vorschlag.kurz && "kurze Nacht",
      vorschlag.puls && "höherer Ruhepuls als üblich",
      vorschlag.aktiv && "gestern viel aktiver als üblich",
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <details className="text-sm text-fg" onToggle={e => {
      if (!e.currentTarget.open) zurueck();
    }}>
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
        Apple Health · optional
      </summary>
      <div className="mb-3 space-y-3 rounded-inner bg-surface-2 p-3 text-sm">
        <p className="text-xs leading-relaxed text-muted">
          Nur hier auf deinem Gerät. Die App speichert weder Datei noch Messwerte. Nur bestätigte
          Stufen zählen wie manuelle Angaben zum Check-in.
        </p>
        <input
          ref={feld}
          type="file"
          accept=".xml,.json,application/xml,text/xml,application/json"
          aria-label="Apple-Health-Datei"
          hidden
          onChange={(e) => {
            const datei = e.target.files?.[0];
            e.target.value = "";
            if (datei) void lies(datei);
          }}
        />
        {stand != null ? (
          <Button type="button" full variant="secondary" onClick={zurueck}>
            {stand === "health" ? "Health" : stand + " %"} · Abbrechen
          </Button>
        ) : !h ? (
          <>
            {direkt && (
              <>
                <p className="text-xs leading-relaxed text-muted">
                  Auf Wunsch liest die App Schlaf, Ruhepuls und gestrige Trainingsminuten aus
                  Apple Health. Zum Vergleich dienen die vorherigen 14 Tage. Du entscheidest bei
                  jedem Abruf und kannst einzelne Werte in Health sperren.
                </p>
                <Button type="button" full onClick={abrufen}>Apple Health abrufen</Button>
              </>
            )}
            <Button type="button" full variant="secondary" onClick={() => feld.current?.click()}>
              Health-Datei wählen
            </Button>
          </>
        ) : (
          <>
            <dl className="space-y-2">
              {h.schlafMin != null && (
                <div>
                  <dt className="text-xs text-muted">Letzte Nacht · 18 bis 12 Uhr</dt>
                  <dd className="font-semibold">
                    {zeit(h.schlafMin)}
                    {h.ueblich.schlafMin != null && ` · sonst ${zeit(h.ueblich.schlafMin)}`}
                  </dd>
                </div>
              )}
              {h.ruhepuls != null && (
                <div>
                  <dt className="text-xs text-muted">Ruhepuls heute</dt>
                  <dd className="font-semibold">
                    {h.ruhepuls} Schläge/min
                    {h.ueblich.ruhepuls != null && ` · sonst ${h.ueblich.ruhepuls}`}
                  </dd>
                </div>
              )}
              {h.aktivMinGestern != null && (
                <div>
                  <dt className="text-xs text-muted">Trainingsminuten gestern</dt>
                  <dd className="font-semibold">
                    {h.aktivMinGestern} Min.
                    {h.ueblich.aktivMinGestern != null &&
                      ` · sonst ${h.ueblich.aktivMinGestern} Min.`}
                  </dd>
                </div>
              )}
            </dl>
            <p className="text-xs leading-relaxed text-muted">
              Vergleich ab fünf erfassten Tagen in den vorigen zwei Wochen. Bei Lücken zählt dein
              Gefühl.
            </p>
            {hinweis && <p className="font-semibold text-fg first-letter:uppercase">{hinweis}</p>}
            {vorschlag && (vorschlag.kurz || vorschlag.energieNiedrig) ? (
              <Button
                type="button"
                full
                onClick={() => {
                  if (h.datum !== todayKey()) return zurueck();
                  onWahl({
                    ...(vorschlag.kurz ? { sleep: 1 } : {}),
                    ...(vorschlag.energieNiedrig ? { energy: 1 } : {}),
                  });
                  zurueck();
                }}
              >
                {[vorschlag.kurz && "Schlaf", vorschlag.energieNiedrig && "Energie"]
                  .filter(Boolean)
                  .join(" und ")}{" "}
                auf „schlecht“ setzen
              </Button>
            ) : (
              <p className="text-xs text-muted">
                Kein Vorschlag zur Anpassung. Bewerte deine Tagesform selbst.
              </p>
            )}
            <Button type="button" full variant="secondary" onClick={zurueck}>
              Messwerte entfernen
            </Button>
          </>
        )}
        {fehler && (
          <p role="alert" className="text-sm text-warnung">
            {fehler}
          </p>
        )}
        <details className="text-xs leading-relaxed text-muted">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent-ink">
            So erhältst du die Datei
          </summary>
          <p>
            Öffne dein Profil in Apple Health und wähle „Alle Gesundheitsdaten exportieren“.
            Entpacke die ZIP-Datei in „Dateien“ und wähle hier export.xml. Große Exporte können
            etwas dauern.
          </p>
          <p className="mt-2">
            Alternativ kannst du mit „Kurzbefehle“ ein Wörterbuch als JSON-Datei sichern. Verwende
            das heutige Datum und ersetze die Beispielzahlen. Lasse fehlende Angaben weg.
          </p>
          <code className="mt-2 block break-all">
            {JSON.stringify({
              datum: todayKey(),
              schlafMin: 420,
              ruhepuls: 60,
              aktivMinGestern: 30,
            })}
          </code>
        </details>
      </div>
    </details>
  );
}

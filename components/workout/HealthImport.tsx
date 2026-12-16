"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  healthVonHand, healthVorschlag, leseHealthDatei, type HealthAuszug, type HealthEingabe,
} from "@/lib/apple-health";
import { appleHealth, istIPhoneApp } from "@/lib/ios";
import { todayKey } from "@/lib/session-model";

function zeit(min: number) {
  return `${Math.floor(min / 60)} Std. ${min % 60} Min.`;
}

const ZEILEN = [
  ["schlafStd", "Schlaf (Std.)"],
  ["ruhepuls", "Ruhepuls"],
  ["hrvMs", "HRV (ms)"],
  ["aktivMinGestern", "Gestern aktiv (Min.)"],
] as const;

/** Kein HTML-Formular und keine Weiterleitung. Beim Verlassen der Eingabe
 * werden auch die unfertigen Felder verworfen. */
function WerteVonHand({ fertig, abbrechen }: {
  fertig: (h: HealthAuszug) => void; abbrechen: () => void;
}) {
  const [werte, setWerte] = useState<HealthEingabe[]>([{}, {}]);
  const [fehler, setFehler] = useState("");
  function pruefe() {
    try {
      fertig(healthVonHand(werte[0], werte[1]));
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Prüfe deine Eingaben.");
    }
  }
  return (
    <div className="space-y-2">
      <p className="text-xs leading-relaxed text-muted">
        Gib nur bekannte Werte ein. Bei „Üblich“ nutze mindestens fünf vergleichbare Tage der
        letzten zwei Wochen. 6,5 Stunden sind 6 Std. 30 Min.
      </p>
      <div className="grid grid-cols-[1.4fr_1fr_1fr] items-center gap-1">
        <span />
        <span className="text-center text-xs font-semibold">Aktuell</span>
        <span className="text-center text-xs font-semibold">Üblich</span>
        {ZEILEN.map(([key, text]) => (
          <div className="contents" key={key}>
            <span className="text-xs font-semibold">{text}</span>
            {werte.map((gruppe, i) => (
              <input
                key={i}
                aria-label={text + (i ? " üblich" : " aktuell")}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                maxLength={7}
                className="min-h-11 w-full min-w-0 rounded-inner border-2 border-rand bg-surface-1 px-1 text-center text-base tabular-nums"
                value={gruppe[key] ?? ""}
                onChange={(e) => {
                  const wert = e.target.value;
                  setFehler("");
                  setWerte((alt) => alt.map((x, j) => i === j ? { ...x, [key]: wert } : x));
                }}
              />
            ))}
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        In Health findest du die Herzfrequenzvariabilität (HRV, SDNN) unter „Herz“.
        Vergleiche möglichst zur gleichen Tageszeit.
      </p>
      {fehler && <p role="alert" className="text-warnung">{fehler}</p>}
      <Button type="button" full onClick={pruefe}>Werte auswerten</Button>
      <Button type="button" full variant="secondary" onClick={abbrechen}>Eingabe verwerfen</Button>
    </div>
  );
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
  const [manuell, setManuell] = useState(false);
  useEffect(() => {
    setDirekt(istIPhoneApp());
    return () => controller.current?.abort();
  }, []);

  function zurueck() {
    controller.current?.abort();
    setManuell(false);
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
      vorschlag.hrv && "niedrigere HRV als üblich",
      vorschlag.aktiv && "gestern viel aktiver als üblich",
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <details className="text-sm text-fg" onToggle={e => {
      if (!e.currentTarget.open) zurueck();
    }}>
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
        Apple Health · Erholung prüfen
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
        ) : !h && manuell ? (
          <WerteVonHand fertig={setDaten} abbrechen={zurueck} />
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
            <Button type="button" full variant={direkt ? "secondary" : "primary"} onClick={() => {
              zurueck();
              setManuell(true);
            }}>
              Werte eingeben
            </Button>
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
              {h.hrvMs != null && (
                <div>
                  <dt className="text-xs text-muted">Herzfrequenzvariabilität heute (SDNN)</dt>
                  <dd className="font-semibold">
                    {h.hrvMs} ms
                    {h.ueblich.hrvMs != null ? ` · sonst ${h.ueblich.hrvMs} ms` : " · Vergleich fehlt"}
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
            {hinweis && <p className="font-semibold text-fg first-letter:uppercase">{hinweis}</p>}
            <details className="text-xs leading-relaxed text-muted">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-accent-ink">
                So bewertet ATLAS deine Erholung
              </summary>
              <p>{manuell ? "ATLAS verwendet deine eingetragenen Vergleichswerte."
                : "ATLAS vergleicht jeden Wert mit dem Median von mindestens fünf erfassten Tagen der letzten zwei Wochen."}</p>
              <p className="mt-2">Für die Energie zählen mindestens zwei dieser Hinweise zusammen.</p>
              <ul className="list-disc space-y-1 pl-4">
                <li>Unter 6 Stunden Schlaf oder mindestens 90 Minuten weniger als üblich</li>
                <li>Ruhepuls mindestens 8 Schläge/min höher als üblich</li>
                <li>HRV mindestens 25 % und 5 ms unter deinem üblichen Wert</li>
                <li>Gestern mindestens 60 Trainingsminuten und mindestens doppelt so viele wie üblich</li>
              </ul>
              <p className="mt-2">Eine kurze Nacht kann allein einen Hinweis zum Schlaf auslösen.
                Die HRV schwankt mit der Tageszeit. Diese Trainingsregeln liefern keine Diagnose.</p>
            </details>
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
        {!h && !manuell && stand == null && <details className="text-xs leading-relaxed text-muted">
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
              hrvMs: 42,
              aktivMinGestern: 30,
            })}
          </code>
          <p className="mt-2">
            Für den Vergleich kannst du unter „verlauf“ eine Liste mit gleich aufgebauten
            Tageswerten der letzten 14 Tage ergänzen. Verwende pro Tag einen Eintrag und für
            „hrvMs“ die Herzfrequenzvariabilität (SDNN) in Millisekunden.
          </p>
        </details>}
      </div>
    </details>
  );
}

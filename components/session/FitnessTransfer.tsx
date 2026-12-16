"use client";

import { Download, HeartPulse } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import { datumsformat } from "@/lib/format";
import { fitnessJson, fitnessKurzbefehl, fitnessZeit, KURZBEFEHL, type FitnessZeit } from "@/lib/fitness-transfer";
import { istIPhoneApp } from "@/lib/ios";
import { kannTimerUebergeben } from "@/lib/systemtimer";
import type { LoggedSession } from "@/lib/types";

const zeitpunkt = datumsformat({
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit",
});

// Ein Aufruf ist keine Bestätigung von Health. Merke nur den Versuch im
// aktuellen Tab, auch für den Wechsel vom Abschluss in den Verlauf.
function bereitsVersucht(start: string) {
  try { return sessionStorage.getItem("spotter.fitness." + start) === "1"; }
  catch { return false; }
}

function ladeDatei(zeit: FitnessZeit) {
  const blob = new Blob([fitnessJson(zeit)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "spotter-training.json";
  document.body.append(a);
  a.click();
  a.remove();
  // Safari kann die Datei nach dem Tap noch asynchron laden.
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

function Zeiten({ zeit }: { zeit: FitnessZeit }) {
  const [bestaetigt, setBestaetigt] = useState(false);
  const [wiederholt, setWiederholt] = useState(() => bereitsVersucht(zeit.start));
  const [blockiert, setBlockiert] = useState(false);
  const [fehler, setFehler] = useState(false);
  const kurzwahl = kannTimerUebergeben(navigator) && !istIPhoneApp();
  const rest = zeit.dauerSek % 60;
  const minuten = Math.floor(zeit.dauerSek / 60);
  const dauer = [minuten && `${minuten} Min`, rest && `${rest} Sek`].filter(Boolean).join(" ");

  const starten = () => {
    if (!bestaetigt) return;
    setBestaetigt(false);
    try { sessionStorage.setItem("spotter.fitness." + zeit.start, "1"); }
    catch { /* Auch bei gesperrtem Speicher nutzbar. */ }
    setWiederholt(true);
    setBlockiert(false);
    try { window.location.assign(fitnessKurzbefehl(zeit)); }
    catch { setBlockiert(true); }
  };

  return (
    <div className="space-y-3 text-left text-sm text-fg">
      <div className="rounded-inner bg-surface-2 p-3">
        <p className="mb-1 font-display text-base font-extrabold">Krafttraining · {dauer}</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 tabular-nums">
          <dt>Beginn</dt><dd className="text-right">{zeitpunkt(zeit.start)}</dd>
          <dt>Ende</dt><dd className="text-right">{zeitpunkt(zeit.ende)}</dd>
        </dl>
        {zeit.gerundet && <p className="mt-1 text-xs text-muted">Dauer und Ende aus der auf Minuten gerundeten Trainingszeit.</p>}
      </div>
      <p>Schon mit der Watch aufgezeichnet? Prüfe zuerst deine Trainings in Health, damit die Einheit nur einmal zählt.</p>
      {kurzwahl && (
        <>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
              Kurzbefehl einmal einrichten
            </summary>
            <ol className="list-decimal space-y-2 pl-5">
              <li>Lege in „Kurzbefehle“ einen Kurzbefehl mit dem Namen „{KURZBEFEHL}“ an.</li>
              <li>Wandle die Kurzbefehlseingabe mit „Wörterbuch aus Eingabe abrufen“ um.</li>
              <li>Lies mit „Wörterbuchwert abrufen“ die Schlüssel <strong>start</strong> und <strong>dauerSek</strong> jeweils aus demselben Wörterbuch. Wandle den Start in ein Datum um.</li>
              <li>Suche nach „Training protokollieren“. Wähle Krafttraining, das Startdatum und die Dauer in Sekunden. Bestätige den Schreibzugriff auf Health beim ersten Aufruf.</li>
            </ol>
            <p className="mt-2">Fehlt die Aktion oder verlangt sie Kalorien, die du nicht kennst, trage das Training manuell ein.</p>
          </details>
          <p className="text-xs text-muted">
            Spotter übergibt nur Beginn, Ende, Dauer und Rundung an „{KURZBEFEHL}“. Verwende deinen eigenen Kurzbefehl.
          </p>
          {wiederholt && (
            <p role="status" className="rounded-inner bg-surface-2 p-3 font-semibold">
              {blockiert ? "Öffnen fehlgeschlagen. Trage die Zeiten manuell ein." :
                "Aufruf bereits versucht. Spotter kann den Eintrag nicht prüfen. Öffne Health, bevor du es erneut versuchst."}
            </p>
          )}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
            <input type="checkbox" className="size-6 shrink-0" checked={bestaetigt}
              onChange={event => setBestaetigt(event.target.checked)} />
            Kurzbefehl eingerichtet, in Health noch kein Eintrag
          </label>
          <Button type="button" full disabled={!bestaetigt} onClick={starten}>
            {wiederholt ? "Erneut versuchen" : "Kurzbefehl starten"}
          </Button>
        </>
      )}
      <details open={!kurzwahl}>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
          Manuell in Health eintragen
        </summary>
        <p>Öffne auf dem iPhone Health, suche „Trainings“ und tippe auf „Daten hinzufügen“ oder „+“. Wähle Krafttraining und übernimm Beginn und Ende. Lass unbekannte Kalorien frei.</p>
        <p className="mt-2">Je nach iOS-Version kannst du auch „Training protokollieren“ in der App „Fitness“ verwenden.</p>
      </details>
      <Button type="button" variant="secondary" full onClick={() => {
        try { ladeDatei(zeit); setFehler(false); }
        catch { setFehler(true); }
      }}>
        <Download size={17} aria-hidden /> Zeiten als JSON
      </Button>
      <p className="text-xs text-muted" role="status">
        {fehler ? "Datei nicht verfügbar. Verwende die Zeiten oben." :
          "Die Datei enthält die Trainingszeiten für eigene Kurzbefehle. Health kann sie nicht direkt importieren."}
      </p>
    </div>
  );
}

export function FitnessTransfer({ session }: { session?: LoggedSession }) {
  const [offen, setOffen] = useState(false);
  const zeit = fitnessZeit(session);
  if (!zeit) return null;
  return (
    <>
      <Button variant="secondary" type="button" full className="px-2 text-sm"
        aria-haspopup="dialog" onClick={() => setOffen(true)}>
        <HeartPulse size={18} aria-hidden /> Apple Health &amp; Fitness
      </Button>
      {offen && createPortal(
        <Sheet open title="Apple Health & Fitness" onClose={() => setOffen(false)}>
          <Zeiten key={zeit.start} zeit={zeit} />
        </Sheet>,
        document.body,
      )}
    </>
  );
}

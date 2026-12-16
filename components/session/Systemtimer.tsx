"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { datumsformat, fmtClock } from "@/lib/format";
import { istIPhoneApp } from "@/lib/ios";
import { kannTimerUebergeben, TIMER_NAME, timerAufruf } from "@/lib/systemtimer";
import { useCountdown } from "@/lib/use-countdown";

const uhrzeit = datumsformat({ hour: "2-digit", minute: "2-digit", second: "2-digit" });
// Die Uhr meldet keinen Start zurück. Nur den Versuch für diesen Tab merken,
// damit auch beim erneuten Öffnen des Dialogs kein zweiter Timer entsteht.
const SCHLUESSEL = "spotter.timer.angefragt";

function Anleitung() {
  return (
    <div className="space-y-2 text-sm leading-snug text-muted">
      <p>Bei gesperrtem iPhone kann der Webton ausbleiben. Ein Timer in „Uhr“ läuft dort weiter.</p>
      <ol className="list-decimal space-y-1.5 pl-5">
        <li>Öffne „Kurzbefehle“ auf dem iPhone. Tippe auf + und nenne den Kurzbefehl genau <b className="text-fg">{TIMER_NAME}</b>.</li>
        <li>Füge die Aktion „Timer starten“ hinzu. Halte die Zahl gedrückt und wähle „Kurzbefehlseingabe“. Stelle die Einheit auf <b className="text-fg">Sekunden</b>.</li>
        <li>Speichere den Kurzbefehl. Tippe während einer Pause oder Zeitübung in Spotter auf „Kurzbefehl öffnen“. Prüfe den Timer in „Uhr“.</li>
      </ol>
      <p>Du kannst den Timer auch direkt in „Uhr“ oder mit Siri stellen. Beim Wechsel der App kann sich das Signal um einige Sekunden verzögern.</p>
    </div>
  );
}

function Laufzeit({ endsAt }: { endsAt: number }) {
  const rest = useCountdown(endsAt);
  const [iphone, setIphone] = useState(false);
  const [anfrage, setAnfrage] = useState<number | null>(null);
  const [fehler, setFehler] = useState(false);
  const offen = useCountdown(anfrage === endsAt ? null : anfrage);

  useEffect(() => {
    setIphone(kannTimerUebergeben(navigator) && !istIPhoneApp());
    try {
      const ziel = Number(sessionStorage.getItem(SCHLUESSEL));
      if (timerAufruf(ziel, Date.now())) setAnfrage(ziel);
    } catch { /* Auch bei gesperrtem Speicher nutzbar. */ }
  }, []);

  function vergessen() {
    setAnfrage(null);
    try { sessionStorage.removeItem(SCHLUESSEL); } catch { /* Speicher gesperrt. */ }
  }

  const angefragt = anfrage === endsAt ? rest > 0 : offen > 0;
  function starten() {
    const url = timerAufruf(endsAt, Date.now());
    if (!iphone || !url || angefragt) return;
    setFehler(false);
    setAnfrage(endsAt);
    try { sessionStorage.setItem(SCHLUESSEL, String(endsAt)); } catch { /* Speicher gesperrt. */ }
    try {
      window.location.assign(url);
    } catch {
      vergessen();
      setFehler(true);
    }
  }

  return (
    <div className="space-y-2 text-sm leading-snug text-fg">
      <p className="flex flex-wrap items-center gap-x-2 tabular-nums">
        <Timer size={17} aria-hidden />
        <strong>{rest > 0 ? `Noch ${fmtClock(rest)}` : "Zeit abgelaufen"}</strong>
        <span className="text-muted">Ende {uhrzeit(new Date(endsAt))} Uhr</span>
      </p>
      {iphone && angefragt ? (
        <div className="rounded-inner bg-surface-2 p-2">
          <p role="status">{anfrage === endsAt
            ? "Prüfe in „Uhr“, ob der Timer gestartet ist."
            : "Die Zeit hat sich geändert. Stoppe den alten Timer in „Uhr“, bevor du einen neuen startest."}</p>
          <Button type="button" className="mt-1 text-sm" variant="secondary" full onClick={vergessen}>
            Kein Timer in „Uhr“ aktiv
          </Button>
        </div>
      ) : iphone && rest > 0 && rest < 86400 ? (
        <>
          <p className="text-muted">Richte „{TIMER_NAME}“ einmal ein. Der Kurzbefehl erhält nur die Restsekunden.</p>
          <Button type="button" variant="secondary" full onClick={starten}>Kurzbefehl öffnen</Button>
        </>
      ) : null}
      {fehler && <p role="status">Öffnen fehlgeschlagen. Stelle den Timer direkt in „Uhr“.</p>}
      {rest > 0 && <p className="text-muted">
        {iphone ? `„Siri, Timer auf ${rest} ${rest === 1 ? "Sekunde" : "Sekunden"}.“ `
          : "Stelle bei gesperrtem Bildschirm einen Timer mit der Restzeit in deiner Uhr-App. "}
        Bei Änderungen oder Abbruch passe den Timer in deiner Uhr-App selbst an.
      </p>}
      {iphone && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
            Kurzbefehl einrichten
          </summary>
          <Anleitung />
        </details>
      )}
    </div>
  );
}

/** Ohne Endzeit in den Einstellungen, mit Endzeit im Training. */
export function Systemtimer({ endsAt, kompakt }: { endsAt?: number | null; kompakt?: boolean }) {
  const laufend = endsAt != null && Number.isSafeInteger(endsAt) && Number.isFinite(new Date(endsAt).getTime());
  if (laufend && !kompakt) return <Laufzeit endsAt={endsAt} />;
  return (
    <details className="w-full text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
        Timer für Sperrbildschirm
      </summary>
      {laufend ? <Laufzeit endsAt={endsAt} /> : <Anleitung />}
    </details>
  );
}

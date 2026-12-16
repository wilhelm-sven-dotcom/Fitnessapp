"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { isCloudConfigured, loadSupabase } from "@/lib/supabase";
import { WATCH_LOKAL, watchCode, watchKanal, watchText, watchVorschlag } from "@/lib/watch-satz";
import { toast } from "@/lib/toast";

type Stand = "aus" | "verbinden" | "an" | "offline";
type Empfang = (text: string) => boolean;
const Watch = createContext<{ stand: Stand; ziel: { current: Empfang | null } } | null>(null);
const AENDERUNG = "spotter-watch-geaendert";

function useCode() {
  const [code, setCode] = useState("");
  useEffect(() => {
    const laden = () => {
      try {
        const c = localStorage.getItem(WATCH_LOKAL);
        setCode(c && /^[0-9a-f]{48}$/.test(c) ? c : "");
      } catch { setCode(""); }
    };
    laden();
    window.addEventListener(AENDERUNG, laden);
    window.addEventListener("storage", laden);
    return () => {
      window.removeEventListener(AENDERUNG, laden);
      window.removeEventListener("storage", laden);
    };
  }, []);
  return code;
}

/** Nur für das aktive Training und nur nach Kopplung. Der geheime Code
 * gelangt nie in die Kanaladresse. Es gibt keine nachträgliche Zustellung. */
export function WatchEmpfang({ children }: { children: ReactNode }) {
  const code = useCode();
  const ziel = useRef<Empfang | null>(null);
  const [stand, setStand] = useState<Stand>("aus");
  useEffect(() => {
    if (!code || !isCloudConfigured()) {
      setStand("aus");
      return;
    }
    const gesehen = new Set<string>();
    let lauf = 0;
    let trennen: (() => void) | undefined;
    function beenden() {
      lauf++;
      trennen?.();
      trennen = undefined;
    }
    async function starten() {
      beenden();
      if (document.hidden || !navigator.onLine) { setStand("offline"); return; }
      const nr = lauf;
      setStand("verbinden");
      try {
        const [client, name] = await Promise.all([loadSupabase(), watchKanal(code)]);
        if (lauf !== nr) return;
        if (!client) { setStand("offline"); return; }
        const kanal = client.channel(name);
        trennen = () => { void client.removeChannel(kanal).catch(() => {}); };
        kanal.on("broadcast", { event: "satz" }, ({ payload }) => {
          if (lauf !== nr || document.hidden) return;
          const daten = watchVorschlag(payload, gesehen);
          if (!daten) return;
          if (!ziel.current?.(watchText(daten)))
            toast("Kein freier Satz. Sende die Eingabe mit offener Satzkarte erneut.");
        }).subscribe(status => {
          if (lauf === nr) setStand(status === "SUBSCRIBED" ? "an" : "offline");
        });
      } catch { if (lauf === nr) setStand("offline"); }
    }
    void starten();
    document.addEventListener("visibilitychange", starten);
    window.addEventListener("online", starten);
    window.addEventListener("offline", starten);
    return () => {
      beenden();
      document.removeEventListener("visibilitychange", starten);
      window.removeEventListener("online", starten);
      window.removeEventListener("offline", starten);
    };
  }, [code]);
  return <Watch.Provider value={{ stand, ziel }}>{children}</Watch.Provider>;
}

/** Nur der im Dock sichtbare Eingabeknopf darf eine Vorschau öffnen. */
export function useWatchSatz(zeige: Empfang) {
  const empfang = useContext(Watch);
  const ref = empfang?.ziel;
  useEffect(() => {
    if (!ref) return;
    ref.current = zeige;
    return () => { if (ref.current === zeige) ref.current = null; };
  }, [ref, zeige]);
  return empfang?.stand ?? "aus";
}

export function WatchEinrichtung() {
  const code = useCode();
  const [zeige, setZeige] = useState(false);
  const [meldung, setMeldung] = useState("");
  const [adresse, setAdresse] = useState("");
  const empfang = useContext(Watch);
  useEffect(() => { setAdresse(location.origin + "/api/watch-satz"); }, []);
  if (!isCloudConfigured()) return null;

  function aendern(aktiv: boolean) {
    try {
      if (aktiv) localStorage.setItem(WATCH_LOKAL, watchCode());
      else localStorage.removeItem(WATCH_LOKAL);
      setZeige(false);
      setMeldung(aktiv ? "Code erstellt. Richte jetzt den Kurzbefehl ein." : "Empfang aus. Der alte Code ist auf diesem Gerät gelöscht.");
      window.dispatchEvent(new Event(AENDERUNG));
    } catch { setMeldung("Lokaler Speicher ist nicht verfügbar."); }
  }

  async function kopieren(wert: string, label: string) {
    try {
      await navigator.clipboard.writeText(wert);
      setMeldung(label + " kopiert.");
    } catch {
      if (wert === code) setZeige(true);
      setMeldung("Markiere den Text und kopiere ihn selbst.");
    }
  }

  return (
    <details className="text-sm leading-snug text-fg" onToggle={e => {
      if (!e.currentTarget.open) { setZeige(false); setMeldung(""); }
    }}>
      <summary className="cursor-pointer py-3 font-semibold text-accent-ink">
        Satz von der Apple Watch
      </summary>
      <div className="space-y-3">
        <p>Mit dem Kurzbefehl „Spotter Satz“ kannst du einen Satz auf der Uhr diktieren und am iPhone prüfen.</p>
        <p className="text-muted">
          Nur mit Internet. Der Kurzbefehl sendet den Kopplungscode und deinen Satztext an Spotter.
          Über Supabase kommen Gewicht und Wiederholungen als Vorschau auf dein Gerät.
          Spotter speichert den Code lokal. Halte ihn geheim und teile den Kurzbefehl nicht.
        </p>
        {!code ? (
          <Button type="button" full onClick={() => aendern(true)}>Watch-Empfang einrichten</Button>
        ) : (
          <>
            <p className="font-semibold">{!empfang ? "Empfang während des Trainings aktiviert." :
              empfang.stand === "an" ? "Empfang bereit." : empfang.stand === "offline" ?
                "Keine Verbindung. Prüfe das Netz und öffne Spotter erneut." : "Verbinde …"}</p>
            <ol className="list-decimal space-y-3 pl-5">
              <li>Lege in „Kurzbefehle“ auf dem iPhone <b>Spotter Satz</b> an. Aktiviere in den Details „Auf Apple Watch anzeigen“. Füge „Text diktieren“ hinzu.</li>
              <li>Füge „Inhalte von URL abrufen“ hinzu. Nimm diese URL, Methode <b>POST</b> und Anfragetext <b>JSON</b>.
                <span className="my-1 block select-all break-all text-xs">{adresse}</span>
                <Button type="button" variant="secondary" full onClick={() => void kopieren(adresse, "Adresse")}>Adresse kopieren</Button>
              </li>
              <li>Erstelle zwei Textfelder. Füge bei <b>code</b> den kopierten Code ein. Wähle bei <b>satz</b> die Variable „Diktierter Text“.
                <Button type="button" className="mt-2" full onClick={() => void kopieren(code, "Code")}>Code kopieren</Button>
                <Button type="button" variant="ghost" full onClick={() => setZeige(!zeige)}>{zeige ? "Code verbergen" : "Code anzeigen"}</Button>
                {zeige && <code className="block select-all break-all text-xs">{code}</code>}
              </li>
              <li>Füge „Ergebnis anzeigen“ hinzu. Erlaube die Verbindung beim ersten Aufruf am iPhone. Öffne im Training eine freie Satzkarte. Lass Spotter im Vordergrund und warte am Diktatknopf auf das Uhrsymbol.</li>
              <li>Starte den Kurzbefehl auf der Uhr. Sage etwa „10 Wiederholungen mit 50 Kilo“. Bestätige den Vorschlag am iPhone. Bei der Kurzhantel gilt das Gewicht pro Hantel.</li>
            </ol>
            <p className="text-muted">Während einer Pause, bei gesperrtem iPhone oder ohne Verbindung wird kein Satz nachgeliefert.</p>
            <Button type="button" full variant="secondary" onClick={() => aendern(false)}>Empfang beenden und Code löschen</Button>
          </>
        )}
        {meldung && <p role="status" className="font-semibold">{meldung}</p>}
      </div>
    </details>
  );
}

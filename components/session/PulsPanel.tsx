"use client";

import { useEffect, useRef, useState } from "react";
import { Bluetooth, HeartPulse } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Segment } from "@/components/ui/Segment";
import { Sheet } from "@/components/ui/sheet";
import { fmtClock } from "@/lib/format";
import { useCountdown } from "@/lib/use-countdown";
import {
  aktuellerPuls, erholungsTipp, mitPuls, pulsFrist, pulsVerlauf, uhrPuls,
  type Atmung, type Pulswert,
} from "@/lib/puls";
import { pulsBluetooth, verbindePuls } from "@/lib/pulssensor";

type Props = {
  open: boolean;
  onClose: () => void;
  pauseId?: string;
  endsAt?: number;
  schonen?: boolean;
  onVerlaengern?: () => void;
  onPuls?: (wert: number | null) => void;
};

/** Auch bei geschlossenem Blatt darf der Sensor im laufenden Training messen.
 * Keine Werte im Sitzungszustand, Browser-Speicher oder ATLAS-Aufruf. */
export function PulsPanel({ open, onClose, pauseId, endsAt, schonen, onVerlaengern, onPuls }: Props) {
  const verbindung = useRef<AbortController | null>(null);
  const pause = useRef(pauseId);
  const [stand, setStand] = useState<"aus" | "suche" | "an">("aus");
  const [hinweis, setHinweis] = useState("");
  const [eingabe, setEingabe] = useState("");
  const [werte, setWerte] = useState<Pulswert[]>([]);
  const [atmung, setAtmung] = useState<Atmung>();
  const rest = useCountdown(open && endsAt != null ? endsAt : null);
  const inPause = !!pauseId && endsAt != null;
  const jetzt = Date.now();
  const letzter = werte.at(-1);
  const frist = letzter && pulsFrist(letzter);
  const wert = aktuellerPuls(werte, jetzt);
  const bpm = wert?.bpm ?? null;
  const verlauf = pulsVerlauf(werte, pauseId, jetzt);
  const eingetragen = uhrPuls(eingabe);
  const melde = useRef(onPuls);
  melde.current = onPuls;

  useEffect(() => {
    pause.current = pauseId;
    // Frühere Pulswerte können die neue Pause nicht beeinflussen.
    setWerte(alt => alt.length ? [] : alt);
  }, [pauseId]);

  useEffect(() => {
    // Beim erneuten Prüfen zählt immer das aktuelle Atemgefühl.
    setAtmung(undefined);
    setEingabe("");
  }, [open, pauseId]);

  useEffect(() => { melde.current?.(bpm); }, [bpm]);
  useEffect(() => {
    if (!frist || bpm === null) return;
    // Das Blatt kann geschlossen sein und der Sensor ohne Trennmeldung
    // verstummen. Dann muss auch die Anzeige am Auslöser verfallen.
    const id = window.setTimeout(() => setWerte(alt => [...alt]), Math.max(0, frist - Date.now()));
    return () => window.clearTimeout(id);
  }, [frist, bpm]);

  function trennen(text = "") {
    verbindung.current?.abort();
    verbindung.current = null;
    setStand("aus");
    setWerte([]);
    setHinweis(text);
  }

  useEffect(() => {
    const aus = () => trennen();
    const sichtbar = () => {
      if (!document.hidden) setWerte(alt => alt.length ? [...alt] : alt);
    };
    window.addEventListener("pagehide", aus);
    document.addEventListener("visibilitychange", sichtbar);
    return () => {
      window.removeEventListener("pagehide", aus);
      document.removeEventListener("visibilitychange", sichtbar);
      verbindung.current?.abort();
      melde.current?.(null);
    };
  }, []);

  function aufnehmen(bpm: number, quelle: Pulswert["quelle"]) {
    const neu = { bpm, quelle, zeit: Date.now(), pauseId: pause.current };
    setWerte(alt => mitPuls(alt, neu));
  }

  async function verbinden() {
    const adapter = pulsBluetooth();
    if (!adapter || verbindung.current) return;
    const ctrl = new AbortController();
    verbindung.current = ctrl;
    setStand("suche");
    setHinweis("");
    setEingabe("");
    setWerte([]);
    try {
      await verbindePuls(adapter, ctrl.signal, puls => {
        if (document.hidden) return;
        if (puls == null) setWerte([]);
        else aufnehmen(puls, "sensor");
      }, () => trennen("Verbindung verloren. Du kannst den Sensor erneut verbinden."));
      if (!ctrl.signal.aborted) setStand("an");
    } catch (e) {
      if (!ctrl.signal.aborted) trennen(e instanceof DOMException && e.name === "NotFoundError"
        ? "" : "Kein Signal. Prüfe deinen Sensor oder übernimm den Puls von deiner Uhr.");
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Puls & Erholung"
      footer={inPause && onVerlaengern ? (
        <div className="flex items-center justify-between gap-2">
          <div className="text-sm font-bold text-muted">
            Pause
            <div className="font-display text-xl font-extrabold tabular-nums text-fg" role="timer">
              {fmtClock(rest)}
            </div>
          </div>
          <Button type="button" className="min-h-12" onClick={() => {
            setAtmung(undefined);
            onVerlaengern();
            onClose();
          }}>+30 s Pause</Button>
        </div>
      ) : undefined}>
      <div className="space-y-3">
        {inPause && (
          <div className="space-y-1.5">
            <h4 className="font-bold">Wie atmest du gerade?</h4>
            <Segment<Atmung> label="Atmung" value={atmung} onChange={setAtmung} options={[
              { value: "ruhig", label: "Ruhig" }, { value: "schwer", label: "Außer Atem" },
            ]} />
            <p className="rounded-inner bg-surface-2 p-2 text-sm leading-snug" role="status">
              <strong>ATLAS · </strong>{erholungsTipp(atmung, verlauf, rest, schonen)}
            </p>
          </div>
        )}
        {wert && (
          <div className="rounded-inner border-dick border-rand p-2">
            <p className="flex items-center gap-2">
              <HeartPulse size={22} aria-hidden />
              <strong className="font-display text-2xl tabular-nums">{wert.bpm}</strong>
              <span className="text-sm">/ min · {wert.quelle === "sensor" ? "Sensor" : "Uhr"}</span>
            </p>
            {inPause && (
              <p className="text-sm leading-snug text-muted">
                {verlauf ? `${verlauf.von} → ${verlauf.bis} in ${verlauf.sek} s · Puls ${verlauf.trend}`
                  : stand === "an" ? "Verlauf nach rund 20 Sekunden in dieser Pause."
                  : "Lies nach frühestens 20 Sekunden noch einmal ab und trage den neuen Puls ein."}
              </p>
            )}
          </div>
        )}
        {stand === "aus" ? (
          <form onSubmit={event => {
            event.preventDefault();
            if (eingetragen == null) return;
            aufnehmen(eingetragen, "uhr");
            setEingabe("");
          }}>
            <label className="block font-bold" htmlFor="puls-uhr">Puls von der Uhr</label>
            <div className="mt-1 flex gap-2">
              <input id="puls-uhr" inputMode="numeric" autoComplete="off" placeholder="z. B. 124"
                value={eingabe} onChange={e => setEingabe(e.target.value)}
                className="min-h-12 w-0 flex-1 rounded-inner border-dick border-rand bg-surface-1 px-2 text-base text-fg"
                aria-invalid={!!eingabe && eingetragen == null} />
              <Button type="submit" className="px-3" variant="strong" disabled={eingetragen == null}>
                Übernehmen
              </Button>
            </div>
            {eingabe && eingetragen == null && <p className="mt-1 text-sm text-gefahr">Bitte prüfe den Pulswert.</p>}
            {letzter && !wert && <p className="mt-1 text-sm">Lies deinen Puls bitte neu ab.</p>}
          </form>
        ) : (
          <div className="space-y-2">
            {!wert && <p role="status" className="text-sm">{stand === "an"
              ? "Warte auf einen aktuellen Messwert. Prüfe den Sitz des Sensors."
              : "Sensor wird verbunden …"}</p>}
            <Button type="button" full variant="secondary" onClick={() => trennen()}>
              {stand === "an" ? "Sensor trennen" : "Abbrechen"}
            </Button>
          </div>
        )}
        {hinweis && <p role="status" className="text-sm">{hinweis}</p>}
        {stand === "aus" && (pulsBluetooth() ? (
          <Button type="button" variant="secondary" full onClick={verbinden}>
            <Bluetooth size={18} aria-hidden /> Pulssensor verbinden
          </Button>
        ) : (
          <p className="text-xs leading-relaxed text-muted">
            Dieser Browser empfängt keine Bluetooth-Pulsdaten. Lies deinen Puls auf der Apple Watch oder am Gerät ab.
          </p>
        ))}
        <p className="text-xs leading-relaxed text-muted">
          Nur für dieses Training. Pulswerte bleiben auf deinem Gerät und werden nicht gespeichert.
          {stand === "an" && " Der Sensor bleibt beim Schließen des Fensters verbunden."}
        </p>
      </div>
    </Sheet>
  );
}

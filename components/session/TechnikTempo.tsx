"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Minus, Plus, Volume2 } from "lucide-react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Toggle } from "@/components/ui/Toggle";
import { primeAudio, tempoTon, tonBereit } from "@/lib/beep";
import { bewegungstempo, takt } from "@/lib/bewegungstempo";
import { technikAnsage } from "@/lib/technik";
import type { Exercise } from "@/lib/types";

// Beim Zurückblättern vor dem ersten Arbeitssatz nicht erneut sprechen.
let einheit = "";
const angekuendigt = new Set<string>();
const blockiert = () => document.hidden || !!document.querySelector('[role="dialog"][aria-modal="true"]');

export function TechnikTempo({ ex, einheitId, erster }: {
  ex: Exercise;
  einheitId: string;
  erster: boolean;
}) {
  const { settings, setTempoSignal, setBewegungstempo } = useTraining();
  const individuell = settings.bewegungstempo?.[ex.id];
  const plan = bewegungstempo(ex, individuell);
  const tipp = technikAnsage(ex);
  const pegel = settings.cueVolume ?? 1;
  const signal = !!settings.tempoSignal && pegel > 0;
  const [offen, setOffen] = useState(false);
  const [sek, setSek] = useState<number | null>(null);
  const [text, setText] = useState(false);
  const [stumm, setStumm] = useState(false);
  const [tonFehlt, setTonFehlt] = useState(false);
  const ton = useRef<SpeechSynthesisUtterance | null>(null);
  const startet = useRef<number | null>(null);
  const auto = useRef<number | undefined>(undefined);

  function schweigen() {
    window.clearTimeout(auto.current);
    const u = ton.current;
    ton.current = null;
    if (u) {
      u.onend = u.onerror = null;
      try { window.speechSynthesis.cancel(); } catch { /* Browser ohne Sprachausgabe */ }
    }
  }

  function vorlesen() {
    if (!tipp || blockiert() || startet.current !== null) return;
    schweigen();
    angekuendigt.add(ex.id);
    setText(true);
    setStumm(true);
    if (!pegel) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth || synth.speaking || synth.pending) return;
      const u = new SpeechSynthesisUtterance(tipp);
      u.lang = "de-DE";
      u.volume = Math.min(1, pegel);
      u.onend = () => { ton.current = null; };
      u.onerror = () => { ton.current = null; setStumm(true); };
      ton.current = u;
      synth.speak(u);
      setStumm(false);
    } catch { ton.current = null; }
  }

  useEffect(() => {
    if (einheit !== einheitId) {
      angekuendigt.clear();
      einheit = einheitId;
    }
    const stoppen = () => {
      schweigen();
      startet.current = null;
      setSek(null);
    };
    document.addEventListener("visibilitychange", stoppen);
    window.addEventListener("pagehide", stoppen);
    if (erster && tipp && pegel && settings.technikVorlesen && !angekuendigt.has(ex.id))
      auto.current = window.setTimeout(vorlesen, 900);
    return () => {
      schweigen();
      document.removeEventListener("visibilitychange", stoppen);
      window.removeEventListener("pagehide", stoppen);
    };
    // Automatik hängt ausschließlich von Übung, erstem Satz und Tonoptionen ab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ex.id, einheitId, erster, tipp, pegel, settings.technikVorlesen]);

  const hin = plan?.tempo.hin;
  const zurueck = plan?.tempo.zurueck;
  const aktiv = sek !== null;
  useEffect(() => {
    if (!hin || !zurueck || !aktiv) return;
    let letzte = -4;
    const schritt = () => {
      if (startet.current === null) return;
      const ms = performance.now() - startet.current;
      if (blockiert() || ms >= 180000) {
        startet.current = null;
        setSek(null);
        return;
      }
      const s = Math.floor(ms / 1000);
      if (s === letzte) return;
      letzte = s;
      setSek(s);
      if (s < 0) return;
      const jetzt = takt({ hin, zurueck }, s);
      if (signal && jetzt.wechsel && ms % 1000 < 250 && !window.speechSynthesis?.speaking) {
        setTonFehlt(!tonBereit());
        tempoTon(jetzt.phase === "hin");
      }
    };
    schritt();
    const id = window.setInterval(schritt, 100);
    return () => window.clearInterval(id);
  }, [aktiv, hin, zurueck, signal]);

  function umschalten() {
    schweigen();
    if (aktiv) {
      startet.current = null;
      setSek(null);
    } else {
      if (signal) primeAudio();
      setTonFehlt(false);
      setText(false);
      // Zeit, um das Handy abzulegen. Keine zusätzlichen Countdown-Töne.
      startet.current = performance.now() + 3000;
      setSek(-3);
    }
  }

  if (!plan && !tipp) return null;
  const jetzt = plan && sek != null && sek >= 0 ? takt(plan.tempo, sek) : null;
  return (
    <div data-testid="technik-tempo" className="mt-1 text-sm">
      {sek !== null && plan ? (
        <div className="flex items-center justify-between gap-2 rounded-card border-dick border-rand bg-sonne p-2 text-sonne-auf">
          <div role="timer" className="font-display text-xl font-extrabold tabular-nums">
            {jetzt ? plan.phasen[jetzt.phase] : "Bereit"} · {jetzt?.rest ?? -sek} s
          </div>
          <Button type="button" className="shrink-0 px-3 text-sm" variant="strong" onClick={umschalten}>Tempo stoppen</Button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-1">
          {tipp && <Button variant="ghost" type="button" className="gap-1 px-2 text-sm text-fg"
            aria-label={text ? "Techniktipp schließen" : "Techniktipp"} aria-expanded={text}
            onClick={() => {
              if (text) { schweigen(); setText(false); }
              else vorlesen();
            }}>
            <Volume2 size={16} aria-hidden /> {text ? "Schließen" : "Techniktipp"}
          </Button>}
          {plan && <Button type="button" variant="ghost" aria-label="Bewegungstempo"
            aria-expanded={offen} className="gap-1 px-2 text-sm text-fg" onClick={() => {
              schweigen();
              setText(false);
              setOffen(!offen);
            }}>
            Tempo {plan.tempo.hin}/{plan.tempo.zurueck} s <ChevronDown size={16} aria-hidden className={offen ? "rotate-180" : ""} />
          </Button>}
        </div>
      )}
      {text && <p role="status" className="mb-2 rounded-inner bg-surface-2 p-2">
        {tipp}{stumm && <span className="block text-xs text-muted">Sprachausgabe aus oder nicht verfügbar.</span>}
      </p>}
      {aktiv && signal && tonFehlt && <p className="mt-1 text-xs text-muted">Ton gesperrt. Folge der Anzeige.</p>}
      {offen && plan && !aktiv && (
        <div className="space-y-2 rounded-card border-dick border-rand bg-surface-1 p-3">
          <p className="text-xs text-muted">Sekunden pro Bewegung für diese Übung. Du hast drei Sekunden zum Bereitmachen. Der Takt endet spätestens nach drei Minuten.</p>
          {(["hin", "zurueck"] as const).map(p => (
            <div key={p} className="flex items-center justify-between gap-1 font-bold">
              {plan.phasen[p]}
              <div className="flex shrink-0 items-center gap-2 tabular-nums">
                <Button type="button" variant="secondary" className="w-11 px-0"
                  aria-label={plan.phasen[p] + " kürzer"} disabled={plan.tempo[p] <= 1}
                  onClick={() => setBewegungstempo(ex.id, { ...plan.tempo, [p]: plan.tempo[p] - 1 })}>
                  <Minus size={16} />
                </Button>
                <span>{plan.tempo[p]} s</span>
                <Button type="button" variant="secondary" className="w-11 px-0"
                  aria-label={plan.phasen[p] + " länger"} disabled={plan.tempo[p] >= 6}
                  onClick={() => setBewegungstempo(ex.id, { ...plan.tempo, [p]: plan.tempo[p] + 1 })}>
                  <Plus size={16} />
                </Button>
              </div>
            </div>
          ))}
          <Toggle label="Ton beim Tempowechsel" checked={!!settings.tempoSignal} onChange={setTempoSignal}
            hint={pegel ? "Hoher Ton hin, tiefer Ton zurück. Gilt für alle Übungen." : "Die Signaltöne sind im Gym-Modus ausgeschaltet."} />
          <Button type="button" full onClick={umschalten}>Tempo starten</Button>
          {individuell && <Button type="button" variant="ghost" full className="text-sm"
            onClick={() => setBewegungstempo(ex.id)}>Vorschlag wiederherstellen</Button>}
        </div>
      )}
    </div>
  );
}

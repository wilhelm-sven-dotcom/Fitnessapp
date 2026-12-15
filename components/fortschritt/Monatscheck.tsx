"use client";

import {
  ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Minus, Moon, TrendingUp,
} from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import {
  monateMitTraining, monatscheck, type Monatsbericht, type Monatsvergleich,
} from "@/lib/monatscheck";
import type { PhaseState } from "@/lib/periodization";
import type { Exercise, LoggedSession } from "@/lib/types";
import { cn } from "@/lib/utils";

const gruppen = [
  { art: "fortschritt", titel: "Das läuft gut", Icon: TrendingUp, farbe: "text-erfolg" },
  { art: "erholung", titel: "Erholung prüfen", Icon: Moon, farbe: "text-info" },
  { art: "plateau", titel: "Stillstand lösen", Icon: Minus, farbe: "text-warnung" },
] as const;
const aufklappen = "min-h-11 cursor-pointer rounded-inner py-3 text-sm font-bold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fokus";

function Trainingstage({ bericht }: { bericht: Monatsbericht }) {
  const { krafttage, saetze, tageImMonat } = bericht;
  return (
    <span className="block">
      <span className="block text-sm font-semibold tabular-nums text-fg">
        {krafttage.length} {krafttage.length === 1 ? "Krafttag" : "Krafttage"}
        {" · "}{saetze} {saetze === 1 ? "Arbeitssatz" : "Arbeitssätze"}
      </span>
      <span className="mt-2 flex h-3 items-center gap-0.5" aria-hidden>
        {Array.from({ length: tageImMonat }, (_, i) => (
          <span
            key={i}
            className={cn("flex-1 rounded-xs", krafttage.includes(i + 1) ? "h-3 bg-info" : "h-1 bg-line")}
          />
        ))}
      </span>
    </span>
  );
}

function Auswertung({ v }: { v: Monatsvergleich }) {
  return (
    <li className="border-b border-line-card py-3 last:border-0 last:pb-0">
      <h5 className="break-words text-base font-bold text-fg">{v.name}</h5>
      <p className="break-words text-3xs text-muted">
        {v.ort && `${v.ort} · `}{v.tage} Tage · je {v.saetze} Sätze
      </p>
      <div className="my-2 flex items-center gap-2 rounded-inner bg-surface-2 px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="text-3xs text-muted">{v.von}</p>
          <p className="text-sm font-bold tabular-nums text-fg">{v.start}</p>
        </div>
        <ArrowRight size={16} className="shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1 text-right">
          <p className="text-3xs text-muted">{v.bis}</p>
          <p className="text-sm font-bold tabular-nums text-fg">{v.ende}</p>
        </div>
      </div>
      <p className="text-sm font-semibold text-fg">{v.grund}</p>
      <p className="mt-1 text-sm leading-relaxed text-muted">{v.tipp}</p>
    </li>
  );
}

function Bilanz({ bericht }: { bericht: Monatsbericht }) {
  const { vergleiche, krafttage } = bericht;
  const offen = vergleiche.filter((v) => v.befund === "offen");
  return (
    <div className="mt-4 space-y-5 pb-2">
      <div>
        <p className="mb-1 text-3xs font-bold text-muted">
          {bericht.laufend ? "Zwischenstand" : "Monatsbilanz · Stand zum Monatsende"}
        </p>
        <Trainingstage bericht={bericht} />
      </div>
      {offen.length === vergleiche.length ? (
        <div className="rounded-inner bg-surface-2 p-3">
          <h4 className="font-bold text-fg">Noch kein klarer Trend</h4>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {!krafttage.length
              ? "Für diesen Monat sind keine regulären Krafttage eingetragen."
              : offen.some((v) => v.tage >= 3)
                ? "Die bisherigen Werte zeigen keine eindeutige Entwicklung. Halte die Ausführung gleich und notiere, wie viele Wiederholungen du noch geschafft hättest."
                : "Für einen Trend brauchst du mindestens drei vergleichbare Tage mit derselben Gewichtsübung am selben Ort. Notiere auch, wie viele Wiederholungen noch möglich gewesen wären."}
          </p>
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-muted">
          Jeweils der erste und letzte Vergleichstag mit Gewicht und durchschnittlichen Wiederholungen pro Satz.
        </p>
      )}
      {gruppen.map(({ art, titel, Icon, farbe }) => {
        const treffer = vergleiche.filter((v) => v.befund === art);
        if (!treffer.length) return null;
        return (
          <section key={art}>
            <h4 className={cn("flex items-center gap-2 font-display text-lg font-extrabold", farbe)}>
              <Icon size={20} aria-hidden /> {titel}
            </h4>
            <ul>{treffer.map((v) => <Auswertung key={v.key} v={v} />)}</ul>
          </section>
        );
      })}
      {offen.length > 0 && (
        <details className="border-t border-line-card">
          <summary tabIndex={0} className={aufklappen}>
            Weiter beobachten · {offen.length}
          </summary>
          <ul className="space-y-3">
            {offen.map((v) => (
              <li key={v.key} className="break-words text-sm">
                <p className="font-semibold text-fg">{v.name}{v.ort && ` · ${v.ort}`}</p>
                <p className="text-muted">{v.tage} {v.tage === 1 ? "Tag" : "Tage"} · {v.grund}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="border-t border-line-card">
        <summary tabIndex={0} className={aufklappen}>
          Was zählt in diesem Check?
        </summary>
        <div className="space-y-2 text-sm leading-relaxed text-muted">
          <p>
            Jeder blaue Strich steht für einen Krafttag. Aufwärmsätze, Ausdauer, Rücken-Reset,
            Prüfungen und Entlastung zählen hier nicht.
          </p>
          <p>
            Für den Leistungsvergleich zählen pro Tag mindestens zwei vollständige Sätze mit
            demselben Gewicht. Übung, Ort, Satzanzahl und Hilfsmittel müssen übereinstimmen.
            Sehr leichte Tage, niedrige Tagesform und Rückenbeschwerden bleiben dabei außen vor.
          </p>
          <p>
            Fortschritt zeigt sich, wenn du an den letzten beiden Vergleichstagen mehr geschafft hast
            als zu Beginn. Für ein Plateau braucht es mindestens vier vergleichbare Tage über
            mindestens zwei Wochen.
          </p>
        </div>
      </details>
    </div>
  );
}

export function Monatscheck({ log, allLib, phase }: {
  log: readonly LoggedSession[];
  allLib: readonly Exercise[];
  phase: PhaseState;
}) {
  const [offen, setOffen] = useState(false);
  const [wahl, setWahl] = useState(0);
  const kurzId = useId();
  const { monate, aktuell } = useMemo(() => {
    const heute = new Date();
    return {
      monate: monateMitTraining(log, heute),
      aktuell: monatscheck(log, allLib, heute, heute, phase),
    };
  }, [log, allLib, phase]);
  const index = Math.min(wahl, monate.length - 1);
  const bericht = useMemo(
    () => index === 0 ? aktuell : monatscheck(log, allLib, monate[index]),
    [index, aktuell, log, allLib, monate],
  );
  const beispiel = aktuell.vergleiche.find((v) => v.befund !== "offen");
  const gruppe = gruppen.find((g) => g.art === beispiel?.befund);
  const pfeil = "flex h-11 w-11 shrink-0 items-center justify-center rounded-inner border border-line text-fg disabled:opacity-40";
  return (
    <>
      <Pressable
        onClick={() => { setWahl(0); setOffen(true); }}
        aria-label="Monatscheck öffnen"
        aria-describedby={kurzId}
        aria-haspopup="dialog"
        className="block w-full rounded-card border-dick border-rand bg-surface-1 p-4 text-left"
      >
        <span className="mb-2 flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-kachel bg-sonne text-sonne-auf">
            <CalendarDays size={18} strokeWidth={2.25} aria-hidden />
          </span>
          <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-2">
            <span className="font-display text-lg font-extrabold text-fg">Monatscheck</span>
            <span className="text-sm font-semibold text-muted">{aktuell.monat}</span>
          </span>
          <ChevronRight className="shrink-0 text-muted" size={18} aria-hidden />
        </span>
        <span id={kurzId} className="block">
          <span className="sr-only">{aktuell.monat}</span>
          <Trainingstage bericht={aktuell} />
          <span className="mt-2 block break-words text-sm leading-snug text-muted">
            {beispiel && gruppe ? (
              <>
                <span className={cn("font-bold", gruppe.farbe)}>{beispiel.name}</span>
                {" · "}{beispiel.befund === "fortschritt" ? beispiel.grund : gruppe.titel}
              </>
            ) : monate.length > 1 ? "Bisher kein klarer Trend · Frühere Monate ansehen" : "Bisher kein klarer Trend · Details ansehen"}
          </span>
        </span>
      </Pressable>
      <Sheet open={offen} onClose={() => setOffen(false)} title="Dein Monatscheck" scrollKey={bericht.monat}>
        <div className="flex items-center gap-2">
          <Pressable aria-label="Vorheriger Monat" className={pfeil} disabled={index >= monate.length - 1}
            onClick={() => setWahl(index + 1)}>
            <ChevronLeft size={20} aria-hidden />
          </Pressable>
          <select
            aria-label="Monat wählen"
            className="min-h-11 min-w-0 flex-1 rounded-inner border-dick border-rand bg-surface-1 px-2 text-base font-semibold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
            value={index}
            onChange={(e) => setWahl(Number(e.target.value))}
          >
            {monate.map((m, i) => (
              <option key={m.getTime()} value={i}>
                {m.toLocaleDateString("de-DE", { month: "long", year: "numeric" })}
              </option>
            ))}
          </select>
          <Pressable aria-label="Nächster Monat" className={pfeil} disabled={!index}
            onClick={() => setWahl(index - 1)}>
            <ChevronRight size={20} aria-hidden />
          </Pressable>
        </div>
        <Bilanz key={bericht.monat} bericht={bericht} />
      </Sheet>
    </>
  );
}

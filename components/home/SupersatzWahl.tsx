"use client";

import { Check, Repeat2 } from "lucide-react";
import { Pressable } from "@/components/ui/pressable";
import type { DailySession } from "@/lib/session-model";
import {
  aktiverSupersatz, supersatzErsparnisSek, supersatzVorschlag, WECHSEL_SEK,
  type Supersatz,
} from "@/lib/supersaetze";
import type { Exercise } from "@/lib/types";
import { cn } from "@/lib/utils";

export function SupersatzWahl({ session, allLib, budget, onChange }: {
  session: DailySession;
  allLib: Exercise[];
  budget: number;
  onChange: (paar?: Supersatz) => void;
}) {
  const aktiv = aktiverSupersatz(session, allLib);
  const paar = aktiv ?? supersatzVorschlag(session, allLib, budget);
  if (!paar) return null;
  const uebungen = paar.map(id => session.items.find(it => it.id === id)!);
  const namen = uebungen.map(it => allLib.find(ex => ex.id === it.exerciseId)!.name);
  const gespart = Math.round(supersatzErsparnisSek({...session, supersatz: paar}, allLib) / 60);
  return (
    <div data-testid="supersatz-vorschlag" className="mx-3 mb-2 mt-1 rounded-inner bg-surface-2 px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-bold text-fg">
          <Repeat2 size={17} aria-hidden />{aktiv ? "Supersatz aktiv" : "Als Supersatz"}
        </p>
        <span className="text-xs font-semibold text-muted">ca. {gespart} Min kürzer</span>
      </div>
      <p className="mt-1 break-words text-sm font-semibold text-fg">{namen.join(" + ")}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        {Math.min(...uebungen.map(it => it.sets))} Runden im Wechsel. Du hast {WECHSEL_SEK} Sekunden zum Wechseln und pausierst nach beiden Übungen.
      </p>
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
          Warum abwechseln?
        </summary>
        <p className="leading-relaxed text-muted">
          Während eine Muskelgruppe arbeitet, erholt sich die andere. In Studien
          sparten Supersätze bei ähnlichem Kraftzuwachs Zeit, fühlten sich aber
          oft anstrengender an. Wenn die Technik leidet oder ein Gerät belegt ist,
          kannst du jederzeit getrennt weitermachen.
        </p>
        <a
          className="inline-flex min-h-11 items-center font-semibold text-accent-ink underline"
          href="https://pubmed.ncbi.nlm.nih.gov/39903375/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Studienübersicht von Zhang et al. (2025)
        </a>
      </details>
      <Pressable
        data-testid="supersatz-toggle"
        aria-pressed={!!aktiv}
        type="button"
        onClick={() => onChange(aktiv ? undefined : paar)}
        className={cn("flex min-h-11 w-full items-center justify-center gap-2 rounded-pill px-3 text-sm font-bold",
          aktiv ? "border border-rand bg-surface-1 text-fg" : "bg-accent text-on-accent")}
      >
        {aktiv && <Check size={16} aria-hidden />}
        {aktiv ? "Supersatz beenden" : "Supersatz aktivieren"}
      </Pressable>
    </div>
  );
}

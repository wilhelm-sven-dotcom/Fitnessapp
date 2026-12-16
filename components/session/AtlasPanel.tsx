"use client";

import { useEffect, useMemo, useRef } from "react";
import { AtlasMark } from "@/components/trainer/AtlasMark";
import { Pressable } from "@/components/ui/pressable";
import { liveLine, motivationLine } from "@/lib/trainer";
import type { ExRecord } from "@/lib/records";
import type { ReadinessScale } from "@/lib/readiness";
import { isFilled } from "@/lib/stats";
import { speak } from "@/lib/voice";
import { cn } from "@/lib/utils";
import type { PlannedExercise } from "@/lib/session-model";
import type { Exercise, LastPerf, Prescription, SetEntry } from "@/lib/types";

/** Vor dem ersten Satz die Einführung zeigen, danach die zuletzt
 * gespeicherten Werte und den unmittelbar umsetzbaren Hinweis. */
export function AtlasPanel({
  ex,
  item,
  sets,
  presc,
  record,
  readiness,
  weightStep,
  lastPerf,
  isExam,
  motivateOn,
  voiceOn,
  satz,
}: {
  ex: Exercise;
  item: PlannedExercise;
  sets: SetEntry[];
  presc: Prescription;
  record: ExRecord | null;
  readiness: ReadinessScale;
  weightStep: number;
  lastPerf: LastPerf | null;
  isExam: boolean;
  motivateOn: boolean;
  voiceOn: boolean;
  /** In der Pause steht die Rückmeldung direkt über der Uhr. */
  satz?: {
    nr: number;
    werte: string;
    live: boolean;
    text: string;
    ansagen: boolean;
    aktion?: string;
    uebernehmen: () => void;
  };
}) {
  const done = sets.filter((s) => !s.warmup && isFilled(s)).length;

  const line = useMemo(() => {
    if (ex.pattern === "cardio") return null;
    const live = isExam
      ? null
      : liveLine({ ex, sets, presc, record, readiness, weightStep, lastPerf });
    if (live && (live.kind !== "presc" || (done === 0 && presc.reason === "start" && presc.suggestedWeight != null)))
      return live;
    if (done === 0 && item.intro) {
      return { text: item.intro, tone: "ok" as const, kind: "intro" as const };
    }
    if (motivateOn) {
      const mot = motivationLine({ ex, sets });
      if (mot) return mot;
    }
    return live;
  }, [ex, sets, presc, record, readiness, weightStep, lastPerf, isExam, motivateOn, done, item.intro]);

  // Sprachausgabe: Intro einmal pro Übung, Reaktionen einmal je Satz-Stand.
  const spokenRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!voiceOn) return;
    if (satz) {
      // Nur während der Pause und erst nach der Bewertung. Eine Online-
      // Antwort spricht der Runner bereits beim Eintreffen.
      if (satz.live || !satz.ansagen) return;
      const key = `${item.id}:${satz.nr}:${satz.werte}`;
      if (spokenRef.current.has(key)) return;
      spokenRef.current.add(key);
      speak(satz.text);
      return;
    }
    if (!line) return;
    const speakable =
      line.kind === "intro" ||
      line.kind === "chase" ||
      line.kind === "rir" ||
      line.kind === "shadow";
    if (!speakable) return;
    const key = `${item.id}:${done}:${line.text}`;
    if (spokenRef.current.has(key)) return;
    spokenRef.current.add(key);
    speak(line.text);
  }, [line, voiceOn, item.id, done, satz]);

  if (satz) {
    return (
      <section data-testid="satzfeedback" aria-label="ATLAS zum letzten Satz"
        className="flex items-center gap-1.5 rounded-kachel border-dick border-rand bg-sonne px-2 py-2 text-sonne-auf min-[375px]:px-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 font-display text-xs font-extrabold tabular-nums">
            <span className="inline-flex items-center gap-1">
              <AtlasMark size={14} live={satz.live} /> ATLAS · Satz {satz.nr}
            </span>
            <span>{satz.werte}</span>
          </div>
          <p aria-live="polite" aria-atomic="true"
            className="mt-0.5 break-words text-sm font-semibold leading-snug">{satz.text}</p>
        </div>
        {satz.aktion && (
          <Pressable type="button" onClick={satz.uebernehmen}
            className="inline-flex min-h-12 touch-manipulation shrink-0 items-center rounded-pill border-dick border-rand bg-strong px-3 font-display text-sm font-extrabold tabular-nums text-on-strong">
            {satz.aktion}
          </Pressable>
        )}
      </section>
    );
  }

  // Cardio hat keine Satz-Reaktionen — dort bleibt das Panel weg. Sonst steht
  // es IMMER (stille Momente zeigen „…"), damit die Bühne nicht springt.
  if (ex.pattern === "cardio") return null;
  const quiet = !line;

  // Antreiben („Noch einer.“) und eigene Ansagen stehen in einer Sonnen-Blase,
  // sonst weiß. Die Blase ist IMMER da (stille Momente zeigen „…“).
  const laut = line?.tone === "push";
  return (
    <section className="flex items-start gap-2.5">
      <span
        aria-hidden
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill border-dick border-rand bg-sonne font-display text-base font-extrabold text-sonne-auf"
      >
        A
      </span>
      <div
        className={cn(
          "min-w-0 flex-1 rounded-card rounded-bl-xs border-dick border-rand px-3.5 py-2.5",
          laut ? "bg-sonne text-sonne-auf" : "bg-surface-1 text-fg",
        )}
      >
        <p className="flex items-center gap-1.5">
          <AtlasMark size={12} className={cn("shrink-0", laut ? "" : "text-muted")} />
          <span className={cn("text-3xs font-bold", laut ? "" : "text-muted")}>ATLAS</span>
        </p>
        <p
          className={cn(
            "mt-0.5 text-base font-semibold leading-snug",
            quiet && "font-normal text-faint",
          )}
          aria-hidden={quiet || undefined}
        >
          {quiet ? "…" : line!.text}
        </p>
      </div>
    </section>
  );
}

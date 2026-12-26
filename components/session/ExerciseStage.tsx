"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ArrowLeftRight, BookOpen, Check, ChevronRight, Minus, Plus, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { BewegungsBild } from "@/components/bewegung/BewegungsBild";
import { useGeraetFoto } from "@/components/geraete/GeraetBild";
import { GeraetZeichnung } from "@/components/geraete/GeraetZeichnung";
import { GeraeteMerker } from "@/components/geraete/GeraeteMerker";
import { geraeteschluessel } from "@/lib/geraetewerte";
import { PhasenFigur } from "@/components/phasen/PhasenFigur";
import { SetRow } from "@/components/workout/SetRow";
import { TechnikTempo } from "@/components/session/TechnikTempo";
import { TimedSet } from "@/components/workout/TimedSet";
import { Button } from "@/components/ui/Button";
import { AtlasMark } from "@/components/trainer/AtlasMark";
import { Sticker } from "@/components/ui/Sticker";
import { Pressable } from "@/components/ui/pressable";
import { beatsRecord, setMetric } from "@/lib/records";
import type { ExRecord } from "@/lib/records";
import { fmtSatz } from "@/lib/format";
import { SPRING } from "@/lib/motion";
import { station } from "@/lib/besetzt";
import { hatBewegung } from "@/lib/bewegung";
import { useTraining } from "@/components/providers/TrainingProvider";
import { istHantelUebung } from "@/lib/exercises";
import { kurzhantelAnzahl } from "@/lib/equipment";
import { modellBild, modelleImPlan, type Modell } from "@/lib/life-fitness";
import { geraetBildUrl, geraetVon } from "@/lib/geraete";
import { figurFor } from "@/lib/phasen/figuren";
import { isFilled } from "@/lib/stats";
import { cn } from "@/lib/utils";
import type { PlannedExercise } from "@/lib/session-model";
import type { Exercise, LastPerf, Prescription, RelatedPerf, SetEntry } from "@/lib/types";

const GRUND: Partial<Record<NonNullable<Prescription["reason"]>, string>> = {
  up: "mehr als letztes Mal",
  down: "etwas leichter als letztes Mal",
  start: "Startgewicht, 2–3 Wdh Reserve",
  lighter: "ruhiger Wiedereinstieg",
};

/** „Vorschlag 22,5 kg × 9 · mehr als letztes Mal“ — der Vorschlag ist das, was
 *  in den Kacheln vorbelegt steht; „Ziel“ bleibt der Bereich aus dem Plan. */
function vorschlagText(p: Prescription, ex: Exercise): string | undefined {
  const timed = ex.unit === "Sek";
  const werte = fmtSatz(p.w, p.r, timed);
  if (!werte)
    return p.reason === "start" && ex.weighted && !timed ? "Startgewicht selbst wählen" : undefined;
  const grund = p.reason ? GRUND[p.reason] : undefined;
  return `Vorschlag ${werte}${grund ? ` · ${grund}` : ""}`;
}

/**
 * Die Bühne: EINE Übung im Fokus. Oben der Übungskopf als Fläche in der
 * Regionsfarbe (kleine Figur, Name, Muskel und Satzstand; wischen blättert),
 * darunter „Anleitung“ und „Tauschen“, dann die Satzliste mit der offenen
 * Satzkarte. „Satz eintragen“ steht im Dock (SessionRunner).
 */
export function ExerciseStage({
  ex,
  pausiert,
  einheitId,
  item,
  sets,
  presc,
  lastPerf,
  relatedPerf,
  nextExName,
  record,
  isExam,
  aidNote,
  weightStep,
  zoetropOn,
  onOpenGuide,
  onSwap,
  onBesetzt,
  onUhrAktiv,
  uhrAktiv,
  onPrev,
  onNext,
  onZusatzsatz,
  onSatzEntfernen,
  onKorrektur,
  feedback,
  vorbelastung,
  folgeziel,
  onWeight,
  onReps,
  onRir,
  onIntensity,
  onCardioMinutes,
}: {
  ex: Exercise;
  pausiert: boolean;
  einheitId: string;
  item: PlannedExercise;
  sets: SetEntry[];
  presc: Prescription;
  lastPerf: LastPerf | null;
  /** Verwandte Übung als Ersatz-Historie — reine Anzeige. */
  relatedPerf: RelatedPerf | null;
  /** Name der nächsten offenen Übung — null, wenn danach der Abschluss kommt. */
  nextExName?: string | null;
  record: ExRecord | null;
  isExam: boolean;
  aidNote?: string;
  /** Gewichtsstufe der aktuellen Übung am Trainingsort. */
  weightStep?: number;
  /** Zoetrop-Gate (settings.zoetrope). */
  zoetropOn?: boolean;
  onOpenGuide: (modelle: Modell[]) => void;
  /** Schnell-Tausch der aktuellen Übung — nur gereicht, wenn erlaubt & Pool da. */
  onSwap?: () => void;
  onBesetzt?: () => void;
  onUhrAktiv: (aktiv: boolean) => void;
  uhrAktiv: boolean;
  /** Wischen über den Übungskopf blättert zwischen Übungen. */
  onPrev: () => void;
  onNext: () => void;
  onZusatzsatz?: () => void;
  onSatzEntfernen?: () => void;
  onKorrektur: (idx: number) => void;
  feedback?: React.ReactNode;
  vorbelastung?: React.ReactNode;
  folgeziel?: { index: number; kg: number; wdh: number };
  onWeight: (i: number, val: string) => void;
  onReps: (i: number, oldVal: string, val: string) => void;
  onRir: (i: number, val: number) => void;
  onIntensity: (i: number, val: number) => void;
  onCardioMinutes: (minuten: string) => void;
}) {
  // Der manuell geöffnete Satz; sonst der erste offene Arbeitssatz.
  const [editIdx, setEditIdx] = useState<number | null>(null);
  useEffect(() => setEditIdx(null), [item.id, sets.length]);
  const reduce = useReducedMotion();

  const cardio = ex.pattern === "cardio";
  const { equip, activeGym, settings } = useTraining();
  const modelle = modelleImPlan(ex, equip, item.modell);
  const [modellwahl, waehleModell] = useState<string>();
  const modell = modelle.find(m => m.key === modellwahl)
    ?? (activeGym && modelle.find(m => settings.geraetewerte?.[geraeteschluessel(activeGym.id, m.key, ex.id)]))
    ?? modelle[0];
  const anleitung = () => onOpenGuide(modell ? [modell, ...modelle.filter(m => m !== modell)] : []);
  const geraet = geraetVon(ex);
  const foto = useGeraetFoto(geraet);
  // Ohne eigenes Foto: das mitgelieferte Bild (kleine Datei) als Kachel.
  const bild = foto ? null : modell ? modellBild(modell) : geraetBildUrl(geraet, true);
  // Auch Zeitgeräte und Stationen mit eigenem Hintergrund zeigen den Ablauf.
  const bewegt = hatBewegung(ex.id);
  const timed = ex.unit === "Sek";

  const activeSetIdx = sets.findIndex((s) => !s.warmup && (s.reps === "" || s.reps == null));
  const effActive = editIdx != null && !sets[editIdx]?.reps ? editIdx : activeSetIdx;
  const work = sets.filter((s) => !s.warmup);
  const done = work.filter(isFilled).length;
  const alleErledigt = !cardio && activeSetIdx < 0;

  const vorschlag = isExam
    ? "Prüfung: Rampe 5 · 4 · 3, steigere zum schweren Test-Satz."
    : vorschlagText(presc, ex);

  // Platzhalter (Vorschlag bzw. zuletzt bewegtes Gewicht).
  const lastW = [...sets]
    .reverse()
    .find((s) => !s.warmup && s.weight !== "" && s.weight != null)?.weight;
  const ghostWeight = ex.weighted
    ? ((lastW as string | undefined) ??
      (presc.suggestedWeight != null ? String(presc.suggestedWeight) : undefined))
    : undefined;
  const ghostReps = presc.r || String(ex.repHigh);

  // Ein Wort über 12 Zeichen („Schulterdrücken,“) passt in der breiten
  // Schrift nicht in eine Zeile — eine Stufe kleiner statt Silbentrennung.
  const langesWort = ex.name.split(/\s+/).some((w) => w.length > 12);
  // Bei Kraftübungen kann schon der Aufwärmsatz an Position 0 stehen.
  // Ein ausgefülltes erstes Feld beendet nur einen Ausdauerblock.
  const cardioDone = cardio && !!sets[0] && sets[0].reps !== "" && sets[0].reps != null;
  const amGeraet = !!station(ex, equip, item.modell);
  const verschiebbar = amGeraet && !alleErledigt && !cardioDone && onBesetzt;
  const kuerzbar = !alleErledigt && !cardio && !isExam && !uhrAktiv && onSatzEntfernen;
  const aktion = "flex min-h-12 flex-1 touch-manipulation items-center justify-center gap-1.5 rounded-pill border-dick border-rand bg-surface-1 px-2 font-display text-sm font-extrabold text-fg";
  const kachel = cn(
    "relative aspect-bild shrink-0 overflow-hidden rounded-kachel border-dick border-rand bg-surface-1",
    amGeraet ? "order-first w-[4.75rem] min-[375px]:w-20 min-[414px]:w-24" : "w-20 min-[375px]:w-24 min-[414px]:w-28",
  );
  const [minuten, setMinuten] = useState(() => String(sets[0]?.reps || item.repLow));
  const figur = figurFor(ex);

  // „Letztes Mal“: stärkster Arbeitssatz nach der Rekord-Kennzahl der Übung
  // (e1RM gewichtet, sonst Wiederholungen bzw. Sekunden) + RIR.
  const bestSatz = (list: SetEntry[]) => {
    const w = list.filter((s) => !s.warmup && isFilled(s));
    if (!w.length) return null;
    return w.reduce((a, b) => (setMetric(ex, b) > setMetric(ex, a) ? b : a));
  };
  const perfLabel = (top: SetEntry) => {
    const rir = !timed && top.rir != null ? ` · RIR ${top.rir}` : "";
    return `${fmtSatz(top.weight, top.reps, timed)}${rir}`;
  };
  const lastInline = (() => {
    const eigen = bestSatz(lastPerf?.sets ?? []);
    if (eigen) return perfLabel(eigen);
    // Kein eigener Verlauf: die verwandte Übung nennen statt „Erstes Mal“.
    const verwandt = bestSatz(relatedPerf?.sets ?? []);
    if (verwandt && relatedPerf) return `${relatedPerf.exName}: ${perfLabel(verwandt)}`;
    return null;
  })();
  const recordLabel = record
    ? record.kind === "weight"
      ? record.label.replace(" × ", " kg × ")
      : record.label
    : undefined;
  const zielLabel = cardio
    ? undefined
    : `Ziel ${item.repLow}${item.repHigh > item.repLow ? `–${item.repHigh}` : ""} ${timed ? "s" : "Wdh"}`;
  const stand = cardio
    ? `${item.repLow}–${item.repHigh} Min`
    : alleErledigt
      ? "Alle Sätze erledigt"
      : `Satz ${Math.min(done + 1, work.length)} von ${work.length}`;

  // Am Anfang ist die Einstiegsentscheidung direkt in der ersten
  // Bildschirmhöhe. Ein manuell abweichender Wert ist keine ATLAS-Steigerung.
  const erster = done === 0 && !isExam && ex.weighted && ex.unit === "Wdh" && !cardio && activeSetIdx >= 0;
  const einstellung = sets[activeSetIdx]?.weight || presc.w;
  const werte = fmtSatz(einstellung, ghostReps, false);
  const anfang = !Number(einstellung) ? "Gewicht mit 2–3 Wdh. Reserve wählen" :
    Number(einstellung) !== Number(presc.w) || presc.reason === "start" ? <>Start mit {werte}<span className="block text-xs font-medium">Lass 2–3 Wdh. in Reserve.</span></> :
    presc.reason === "up" ? `Erhöhen auf ${werte}` :
    presc.reason === "down" ? `Senken auf ${werte}` :
    presc.reason === "lighter" ? `Ruhig starten mit ${werte}` :
    `Gewicht halten · ${werte}`;
  const merker = modell && activeGym && (
    <div className="mt-2">
      <GeraeteMerker key={geraeteschluessel(activeGym.id, modell.key, ex.id)}
        ort={activeGym} modell={modell} ex={ex}
        weiter={modelle.length > 1
          ? () => waehleModell(modelle[(modelle.indexOf(modell) + 1) % modelle.length].key)
          : undefined}
      />
    </div>
  );
  const werkzeuge = (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Pressable
          onClick={anleitung}
          className={aktion}
        >
          {modell ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="h-9 w-9 rounded-inner bg-white object-contain p-0.5" alt="" src={modellBild(modell)} />
          ) : <BookOpen size={18} aria-hidden />}
          Anleitung
        </Pressable>
        {onSwap && (
          <Pressable
            onClick={onSwap}
            aria-label={`${ex.name} tauschen`}
            className={aktion}
          >
            <ArrowLeftRight size={18} aria-hidden /> Tauschen
          </Pressable>
        )}
      </div>
      {aidNote && (
        <Pressable
          onClick={anleitung}
          className="mt-1 flex min-h-11 w-full items-center gap-1.5 rounded-inner text-sm text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        >
          <Wrench size={14} className="shrink-0" aria-hidden />
          <span className="min-w-0 truncate">Hilfsmittel: {aidNote}</span>
        </Pressable>
      )}
    </>
  );

  return (
    <section data-testid="stage-order">
      {/* Übungskopf = Wischfläche: horizontal blättern; Satzliste darunter
          bleibt reine Tipp-Zone. */}
      <motion.div
        className={cn(
          "relative mt-2 flex items-center rounded-card border-dick border-rand bg-accent text-on-accent shadow-hart",
          amGeraet ? "gap-1.5 px-2 py-1.5 min-[375px]:gap-2 min-[375px]:px-2.5" : "gap-2 px-3 py-2.5 min-[390px]:p-3",
          verschiebbar && kuerzbar && "max-[375px]:py-1",
        )}
        drag={reduce ? false : "x"}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.18}
        dragMomentum={false}
        onDragEnd={(_, info) => {
          if (info.offset.x < -56 || info.velocity.x < -500) onNext();
          else if (info.offset.x > 56 || info.velocity.x > 500) onPrev();
        }}
      >
        {/* Gerät mit eigenem Foto: das Foto füllt die Karte, eine feste
            Tinte-Abdeckung hält die weiße Schrift lesbar. Eigene Ebene mit
            overflow-hidden, damit der Sticker über die Kante ragen darf.
            Bilder fangen keine Gesten ab (Wischen, langes Drücken). */}
        {foto && (
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={foto} alt="" draggable={false} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-bild-scrim" />
          </div>
        )}
        {!cardio && !bewegt && !(geraet && !foto) && (
          <div className="relative w-14 shrink-0" aria-hidden>
            <PhasenFigur
              figur={figur}
              mode={alleErledigt ? "freeze" : "zoetrop"}
              color="var(--on-accent)"
              zoetropOn={zoetropOn}
            />
          </div>
        )}
        <div className="relative flex min-w-0 flex-1 items-center justify-between gap-1.5">
          <div className="min-w-0 flex-1">
            <h2
              aria-label={ex.name}
              className={cn(
                "min-w-0 hyphens-auto break-words font-display font-extrabold leading-tight",
                langesWort || verschiebbar ? "text-lg min-[390px]:text-xl" : "text-xl min-[390px]:text-2xl",
              )}
            >
              {modell ? ex.name.replace(/ \(Maschine\)$/, "") : ex.name}
            </h2>
            {modell && <p className="mt-0.5 break-words text-xs">{modell.label}</p>}
            <p className="mt-0.5 text-xs font-semibold tabular-nums min-[375px]:text-sm">
              {stand}
              {zielLabel && !alleErledigt && !kuerzbar ? ` · ${zielLabel.replace(/^Ziel /, "")}` : ""}
            </p>
          </div>
          {(verschiebbar || kuerzbar) && <div className="flex shrink-0 flex-col gap-1">
            {/* Neben dem Namen erreichbar, auch wenn ATLAS die übrigen
                Werkzeuge unter die Eingabekarte verschiebt. */}
            {verschiebbar && (
              <Pressable type="button" aria-label="Gerät belegt" aria-haspopup="dialog"
                onPointerDownCapture={e => e.stopPropagation()} onClick={onBesetzt}
                className="flex min-h-11 shrink-0 touch-manipulation items-center justify-center rounded-pill border-dick border-rand bg-sonne px-2 font-display text-sm font-extrabold text-sonne-auf min-[375px]:px-3">
                Belegt
              </Pressable>
            )}
            {kuerzbar && (
              <Button type="button" variant="secondary" aria-label="Einen Satz entfernen"
                onPointerDownCapture={e => e.stopPropagation()} onClick={onSatzEntfernen}
                className="gap-0.5 whitespace-nowrap px-1 text-sm min-[375px]:px-2">
                <Minus size={14} aria-hidden /> 1 Satz
              </Button>
            )}
          </div>}
        </div>
        {/* Die Kachel bei Geräten steht links. Rechts ist Platz für „Belegt“. */}
        {bewegt && (
          <Pressable
            type="button"
            aria-haspopup="dialog"
            aria-label={modell ? `Originalfoto und Bewegung für ${ex.name}` : `Bewegung für ${ex.name}`}
            onClick={anleitung}
            className={kachel}
          >
            <BewegungsBild id={ex.id} klein steht={alleErledigt || cardioDone || zoetropOn === false} />
          </Pressable>
        )}
        {/* Gerät ohne eigenes Foto: das mitgelieferte Bild als Kachel,
            sonst die Zeichnung in Weiß auf Blau. */}
        {!bewegt && geraet && !foto && bild && (
          <div
            aria-hidden
            className={cn(kachel, "pointer-events-none")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={bild}
              alt=""
              draggable={false}
              decoding="async"
              className={cn("h-full w-full", bild.startsWith("/geraete/life-fitness/") ? "bg-white object-contain" : "object-cover")}
            />
          </div>
        )}
        {!bewegt && geraet && !foto && !bild && (
          <div aria-hidden className="relative order-first w-16 shrink-0 self-end min-[375px]:w-20">
            <GeraetZeichnung geraet={geraet} variante="auf-blau" />
          </div>
        )}
        {/* Die Region als Sticker an der Kartenkante (Wort, nicht Farbe). */}
        <Sticker drehung={amGeraet ? -3 : 4} ton={amGeraet ? "weiss" : "sonne"}
          className={cn("pointer-events-none absolute -top-3.5 hidden max-w-48 overflow-hidden min-[375px]:flex",
            amGeraet ? "left-2 text-xs" : "right-3")}>
          {ex.tag}
        </Sticker>
      </motion.div>

      {(!feedback || cardio) && merker}
      {vorbelastung ?? (erster && (
        <p data-testid="atlas-start" className="mt-2 flex items-center gap-1.5 rounded-kachel border-dick border-rand bg-sonne px-2 py-1.5 text-sm font-bold leading-tight tabular-nums text-sonne-auf">
          <span className="inline-flex items-center gap-1 font-display text-xs font-extrabold"><AtlasMark size={14} /> ATLAS</span>
          <span>{anfang}</span>
        </p>
      ))}
      {!erster && (!feedback || cardio) && werkzeuge}
      {cardio && item.why && !cardioDone && <p className="mt-2 text-sm leading-snug text-muted">{item.why}</p>}
      {feedback && <div className="mt-2">{feedback}</div>}

      {alleErledigt && onZusatzsatz && (
        <Button type="button" variant="secondary" full className="mt-3 min-h-12"
          onClick={onZusatzsatz} aria-label="Einen Satz hinzufügen">
          <Plus size={18} aria-hidden /> Noch ein Satz
        </Button>
      )}

      {/* Nach dem letzten Satz liegt die nächste Aktion vor der Satzliste. */}
      {alleErledigt && (
        <Button size="lg" full onClick={onNext} className="mt-3 whitespace-nowrap">
          {nextExName ? (
            <>
              <span className="shrink-0">Nächste Übung</span>
              <span className="min-w-0 truncate font-normal">{nextExName}</span>
              <ChevronRight size={18} strokeWidth={2.5} className="shrink-0" aria-hidden />
            </>
          ) : (
            <>
              <Check size={18} strokeWidth={2.5} aria-hidden /> Zum Abschluss
            </>
          )}
        </Button>
      )}

      {cardio ? (
        <div className="mt-3 rounded-card border-dick border-rand bg-surface-1 p-4">
          {ex.steps.length > 0 && (
            <ol className="mb-3 space-y-1.5">
              {ex.steps.map((st, i) => (
                <li key={i} className="flex gap-2 text-sm leading-relaxed text-muted">
                  <span className="tabular-nums text-faint">{i + 1}</span>
                  <span>{st}</span>
                </li>
              ))}
            </ol>
          )}
          {!cardioDone && (
            <label className="mb-3 flex items-center justify-between gap-2 text-sm font-bold">
              Dauer in Minuten
              <input type="text" inputMode="numeric" maxLength={3} readOnly={uhrAktiv}
                className="h-11 w-20 rounded-inner border-dick border-rand bg-surface-1 text-center text-base tabular-nums"
                value={minuten} onChange={(e) => setMinuten(e.target.value.replace(/\D/g, ""))} />
            </label>
          )}
          {!cardioDone && Number(minuten) > 0 && (
            <div className="mb-3">
              <TimedSet key={minuten} zielSek={Number(minuten) * 60} onUhrAktiv={onUhrAktiv} />
            </div>
          )}
          <Button
            variant={cardioDone ? "secondary" : "primary"}
            size="lg"
            full
            disabled={!cardioDone && Number(minuten) < 1}
            onClick={() => onCardioMinutes(cardioDone ? "" : String(Number(minuten)))}
          >
            <Check size={18} strokeWidth={2.5} aria-hidden />
            {cardioDone ? `${sets[0].reps} Min · Ändern` : "Als erledigt markieren"}
          </Button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {(() => {
            let workIdx = 0;
            // Anzeige und Speicherung verwenden weiterhin denselben Satzindex.
            // Offene Aufwärmsätze bleiben vor dem ersten Arbeitssatz erreichbar.
            const zeilen = sets.map((s, i) => {
              const label = s.warmup ? "Aufwärmen" : `Satz ${++workIdx}`;
              const filled = s.reps !== "" && s.reps != null;
              const state: "active" | "done" | "upcoming" =
                filled ? "done" : i === effActive ? "active" : "upcoming";
              const ziel = state === "active" && folgeziel?.index === i ? folgeziel : undefined;
              return (
                // Die Position nur beim Satzwechsel messen und animieren.
                // Einzelne Ziffern im Eingabefeld ändern die Reihenfolge nicht.
                <motion.div key={i} layout={reduce ? false : "position"} layoutDependency={effActive} transition={SPRING.panel}>
                  <SetRow
                    label={label}
                    exerciseName={ex.name}
                    weighted={ex.weighted}
                    isWarmup={!!s.warmup}
                    unit={ex.unit}
                    set={s}
                    dumbbellCount={kurzhantelAnzahl(ex)}
                    state={state}
                    ghostWeight={s.warmup ? undefined : ziel ? String(ziel.kg) : ghostWeight}
                    ghostReps={s.warmup && !timed ? undefined : ziel ? String(ziel.wdh) : ghostReps}
                    weightStep={weightStep}
                    alignWeightToStep={activeGym?.nurLifeFitness && !istHantelUebung(ex)}
                    zielLabel={zielLabel}
                    lastLabel={lastInline}
                    vergleich={lastPerf?.sets}
                    vorschlag={state === "active" && !s.warmup && !erster && !(ziel && feedback) && (isExam || !s.weight ||
                      (presc.w && Number(s.weight) === Number(presc.w))) ? vorschlag : undefined}
                    onUhrAktiv={onUhrAktiv}
                    onWeight={(val) => onWeight(i, val)}
                    onReps={(oldVal, val) => onReps(i, oldVal, val)}
                    onRir={(val) => onRir(i, val)}
                    onIntensity={(val) => onIntensity(i, val)}
                    onActivate={() => filled ? onKorrektur(i) : setEditIdx(i)}
                    onDeactivate={() => setEditIdx((k) => (k === i ? null : k))}
                    recordLabel={recordLabel}
                    isRecord={beatsRecord(ex, s, record ?? null)}
                  />
                </motion.div>
              );
            });
            const davor = (i: number) => done === 0 && !!sets[i].warmup && !isFilled(sets[i]);
            const aktiv = (i: number) => i === effActive || davor(i);
            return (
              <>
                {zeilen.filter((_, i) => aktiv(i))}
                {erster && werkzeuge}
                {!pausiert && !uhrAktiv && !alleErledigt && !sets[effActive]?.warmup && (
                  <TechnikTempo key={`${item.id}:${ex.id}:${effActive}:${done}`}
                    ex={ex} einheitId={einheitId} erster={done === 0} />
                )}
                {item.why && done === 0 && <p className="text-sm leading-snug text-muted">{item.why}</p>}
                {feedback && <>{merker}{werkzeuge}</>}
                {zeilen.filter((_, i) => !aktiv(i))}
              </>
            );
          })()}
        </div>
      )}
    </section>
  );
}

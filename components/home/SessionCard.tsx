"use client";

import { BookOpen, ChevronRight, Pencil, RefreshCw } from "lucide-react";
import { useImperativeHandle, useMemo, useState, type Ref } from "react";
import { BewegungsMini } from "@/components/bewegung/BewegungsMini";
import { GeraetBild } from "@/components/geraete/GeraetBild";
import { PhasenFigur } from "@/components/phasen/PhasenFigur";
import { Kicker } from "@/components/ui/Kicker";
import { Pressable } from "@/components/ui/pressable";
import { Sprechblase } from "@/components/ui/Sprechblase";
import { WishBar } from "@/components/home/WishBar";
import { useTraining } from "@/components/providers/TrainingProvider";
import { GuideSheet } from "@/components/workout/GuideSheet";
import {
  itemExercise,
  prefillFor,
  prescForItem,
  type ActiveSessionState,
} from "@/lib/active-session";
import { effectiveProfile } from "@/lib/athlete";
import { hatBewegung } from "@/lib/bewegung";
import { studioVerlauf } from "@/lib/lf-uebernahme";
import { pauseStufe } from "@/lib/progression";
import { fmtGewicht, fmtSatz } from "@/lib/format";
import { REGION_AUF, REGION_FLAECHE, regionOf } from "@/lib/phasen/band";
import { modelleFuer } from "@/lib/life-fitness";
import { geraetVon } from "@/lib/geraete";
import { kurzhantelAnzahl } from "@/lib/equipment";
import { figurFor } from "@/lib/phasen/figuren";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";
import type { DailySession } from "@/lib/session-model";
import { ATLAS_MIN_UEBUNGEN, uebungsLage, type AtlasFehler } from "@/lib/today-session";
import type { Exercise } from "@/lib/types";

/** Warum nur der Basisplan steht — vorher hieß JEDER Ausgang „nicht
 *  erreichbar“, auch das Minuten-Limit, gegen das Weiterklicken nicht hilft. */
const FEHLER_TEXT: Record<AtlasFehler, string> = {
  schonung: "Basisplan · Mit deinen Schonbereichen bleiben zu wenige Übungen für ATLAS.",
  limit: "Plan: Basisplan. ATLAS ist ausgelastet, in einer Minute nochmal",
  zeit: "Plan: Basisplan. ATLAS brauchte zu lange",
  netz: "Plan: Basisplan. ATLAS war nicht erreichbar",
  ueberlastet: "Plan: Basisplan. ATLAS ist gerade überlastet",
  aus: "Plan: Basisplan. ATLAS ist nicht eingerichtet",
  schluessel: "Plan: Basisplan. Der Schlüssel für ATLAS wird nicht angenommen",
  guthaben: "Plan: Basisplan. ATLAS pausiert, das Guthaben im Anthropic-Konto ist aufgebraucht",
  zugang: "Plan: Basisplan. ATLAS braucht den Zugangscode (Einstellungen)",
  // „wenig“ bekommt unten die Zahlen des Orts.
  wenig: "Plan: Basisplan. Für ATLAS sind hier zu wenige Übungen wählbar",
  ablehnung: "Plan: Basisplan. ATLAS hat die Anfrage abgelehnt",
  abgeschnitten: "Plan: Basisplan. Der Plan von ATLAS kam unvollständig an",
  unbrauchbar: "Plan: Basisplan. Der Plan von ATLAS war nicht zu gebrauchen",
  anfrage: "Plan: Basisplan. ATLAS hat die Anfrage nicht angenommen",
  abgebrochen: "Plan: Basisplan. ATLAS war nicht erreichbar",
};

/** Ziel-Schema einer Zeile: „4 × 6–10 Wdh“ bzw. „3 × 30–45 s“. */
function zielVon(sets: number, lo: number, hi: number, sek: boolean): string {
  return `${sets} × ${lo}${hi > lo ? `–${hi}` : ""} ${sek ? "s" : "Wdh"}`;
}

/**
 * Die heutige Einheit „spotter“: EINE Karte mit Rand und hartem Schatten
 * (Name der Einheit, die Übungen als Zeilen mit Nummer-Kachel in der
 * Regionsfarbe, Figur, Schema · Muskel, Gewicht; unten die Plan-Quelle),
 * darunter ATLAS’ Begründung als Sprechblase und das Umbauen. Zeit und
 * „Los geht’s“ stehen im Dock über der Tab-Leiste (StartDock).
 */
export function SessionCard({
  ref,
  session,
  allLib,
  entries,
  onEdit,
  onRegenerate,
  regenerating,
  atlasFehler,
  locked,
  spareSlot,
  supersatzSlot,
}: {
  ref?: Ref<() => void>;
  session: DailySession;
  allLib: Exercise[];
  entries?: ActiveSessionState["entries"];
  onEdit: () => void;
  /** Neu ansetzen, optional mit Wunsch-Text. */
  onRegenerate: (wish?: string) => void;
  regenerating?: boolean;
  /** Grund, warum ATLAS nichts geliefert hat — null = kein Fehler. */
  atlasFehler?: AtlasFehler | null;
  /** Einheit läuft bereits — Umbau gesperrt. */
  locked?: boolean;
  /** Slot für den „Rücken schonen"-Schalter der Startseite. */
  spareSlot?: React.ReactNode;
  supersatzSlot?: React.ReactNode;
}) {
  const {
    equip,
    activeGym,
    log,
    lastPerf,
    settings,
    body,
    daysAgo,
    weightStep,
    hantelStep,
    has,
    disabledExercises,
    readinessScale,
  } = useTraining();
  const byId = useMemo(() => new Map(allLib.map((e) => [e.id, e])), [allLib]);

  const zeilen = useMemo(() => {
    const uebernommen = activeGym?.nurLifeFitness
      ? studioVerlauf(log, activeGym).uebernommen.slice().reverse()
      : [];
    const opts = {
      allLib,
      lastPerf,
      daysAgo,
      weightStep,
      hantelStep,
      variant: session.variant,
      scale: readinessScale,
      profile: effectiveProfile(settings, body),
    };
    return session.items.flatMap((it) => {
      const basis = byId.get(it.exerciseId);
      if (!basis) return [];
      const ex = itemExercise(basis, it);
      const lp = lastPerf(ex.id);
      const sets =
        entries?.[it.id] ?? prefillFor(it, basis, { ...opts, lastPerf: () => lp }, false);
      const arbeit = sets.filter((s) => !s.warmup);
      const weight = ex.weighted
        ? Number((arbeit.find((s) => !s.reps) ?? arbeit[0])?.weight) || null
        : null;
      const lastTop = Math.max(
        0,
        ...(lp?.sets ?? [])
          .filter((s) => !s.warmup && Number(s.reps) > 0)
          .map((s) => Number(s.weight) || 0),
      );
      const plus = weight != null && lastTop > 0 && weight > lastTop ? weight - lastTop : null;
      const ziel =
        ex.pattern === "cardio"
          ? `${it.repLow}${it.repHigh > it.repLow ? `–${it.repHigh}` : ""} Min`
          : session.variant === "exam" && ex.weighted && lastTop > 0
            ? "5 · 4 · 3 Wdh"
            : zielVon(arbeit.length || it.sets, it.repLow, it.repHigh, ex.unit === "Sek");
      let vergleich;
      if (lp && !entries && (session.variant ?? "normal") === "normal" && ex.pattern !== "cardio") {
        const vorschlag = prescForItem(ex, { ...opts, pause: pauseStufe(daysAgo) }, lp);
        const zeit = ex.unit === "Sek";
        const vorher = lp.sets.filter((s) => !s.warmup && Number(s.reps) > 0);
        if (vorher.length && vorschlag.r) {
          const arbeitssaetze = vorher.map((s) => fmtSatz(s.weight, s.reps, zeit));
          vergleich = {
            zuletzt: new Set(arbeitssaetze).size === 1 && arbeitssaetze.length > 1
              ? `${arbeitssaetze.length} Sätze mit je ${arbeitssaetze[0]}`
              : arbeitssaetze.join(" · "),
            heute: fmtSatz(vorschlag.w, vorschlag.r, zeit),
          };
        }
      }
      const alt = !lp && !entries ? uebernommen.find(e => e.ziel?.id === ex.id)?.von : undefined;
      const vergleichAlt = alt && `${alt.name} · ${alt.sets.filter(s=> !s.warmup && Number(s.reps)>0).map(s=>fmtSatz(s.weight,s.reps,false)).join(" · ")}`;
      return [{ it, ex, weight, plus, ziel, vergleich, vergleichAlt, geschaetzt: !lp && !entries && !!weight }];
    });
  }, [
    session.items,
    session.variant,
    activeGym,
    log,
    byId,
    allLib,
    lastPerf,
    settings,
    body,
    weightStep,
    hantelStep,
    daysAgo,
    readinessScale,
    entries,
  ]);

  // Während ATLAS antwortet, kann sich die Liste ändern. Die geöffnete
  // Vorschau bleibt bei ihrer Übung, auch wenn der neue Plan i1 erneut nutzt.
  const [vorschau, setVorschau] = useState<{
    index: number;
    liste: typeof zeilen;
    planId: string;
  } | null>(null);
  const aktiv = vorschau?.liste[vorschau.index];
  useImperativeHandle(
    ref,
    () => () => {
      if (zeilen.length) setVorschau({ index: 0, liste: zeilen, planId: session.id });
    },
    [session.id, zeilen],
  );

  // ATLAS plant erst ab fünf wählbaren Übungen. Die Meldung sagt, woran es
  // liegt: im Katalog ausgeblendet oder zu wenige Geräte am Ort.
  const wenigText = useMemo(() => {
    const { aktiv, ausgeblendet } = uebungsLage(allLib, has, disabledExercises);
    const n = aktiv === 1 ? "ist nur 1 Übung" : `sind nur ${aktiv} Übungen`;
    return ausgeblendet > 0
      ? `Plan: Basisplan. ATLAS braucht mindestens ${ATLAS_MIN_UEBUNGEN} Übungen, hier ${n} aktiv. ${ausgeblendet} sind im Katalog ausgeblendet`
      : `Plan: Basisplan. ATLAS braucht mindestens ${ATLAS_MIN_UEBUNGEN} Übungen, mit den Geräten hier ${n} möglich (Einstellungen → Orte & Geräte)`;
  }, [allLib, has, disabledExercises]);

  const quelle = regenerating
    ? "Basisplan steht · ATLAS stellt gerade um"
    : session.source === "atlas"
      ? "Plan: von ATLAS zusammengestellt"
      : session.source === "manuell"
        ? "Eigener Plan"
        : settings.aiPlanning === false
          ? "Basisplan · KI ausgeschaltet"
          : atlasFehler === "wenig"
            ? wenigText
            : atlasFehler && atlasFehler !== "abgebrochen"
              ? FEHLER_TEXT[atlasFehler]
              : "Plan: Basisplan";

  return (
    <div className="mb-4 space-y-3">
      {/* Übungen: Nummer als Kachel in der Regionsfarbe, Figur in Tinte,
          Schema · Muskel, Gewicht rechts. */}
      <section className="overflow-hidden rounded-card border-dick border-rand bg-surface-1 shadow-hart">
        <div className="px-4 pb-2 pt-3.5">
          <h2 className="font-display text-lg font-extrabold leading-tight text-fg">
            {session.name}
          </h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-accent-ink">
            <BookOpen size={16} aria-hidden /> Übung antippen für die Anleitung
          </p>
        </div>
        {supersatzSlot}
        <ol>
          {zeilen.map((z, i) => {
            const m = muscleOf(z.ex);
            const region = regionOf(z.ex);
            const modell = modelleFuer(z.ex, equip)[0];
            const hanteln = kurzhantelAnzahl(z.ex);
            const geraet = geraetVon(z.ex);
            return (
              <li
                key={z.it.id}
                data-exercise-id={z.ex.id}
                className={i > 0 ? "border-t-2 border-dashed border-line-card" : undefined}
              >
                <Pressable
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setVorschau({ index: i, liste: zeilen, planId: session.id })}
                  className="flex w-full items-center gap-2 px-3 py-3 text-left hover:bg-surface-2 focus-visible:ring-inset"
                >
                  <span aria-hidden className="relative mr-1 shrink-0">
                    {hatBewegung(z.ex.id) ? (
                      <BewegungsMini id={z.ex.id} className="h-14 w-14" />
                    ) : geraet ? (
                      <span className="block h-14 w-14 overflow-hidden rounded-kachel border-dick border-rand bg-surface-1">
                        <GeraetBild modell={modell} geraet={geraet} dekorativ klein />
                      </span>
                    ) : (
                      <span className="block w-14 px-2">
                        <PhasenFigur figur={figurFor(z.ex)} color="var(--fg)" />
                      </span>
                    )}
                    <span
                      className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-rand font-display text-xs font-extrabold tabular-nums"
                      style={{ backgroundColor: REGION_FLAECHE[region], color: REGION_AUF[region] }}
                    >
                      {i + 1}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="sr-only">Anleitung für </span>
                    <span className="block break-words font-display text-base font-extrabold leading-tight text-fg">
                      {session.supersatz?.includes(z.it.id) && (
                        <span className="mr-1.5 inline-block rounded-kachel bg-sonne px-1.5 py-0.5 align-middle text-xs font-bold text-sonne-auf">
                          {session.supersatz[0] === z.it.id ? "A" : "B"}
                        </span>
                      )}
                      {z.ex.name}
                    </span>
                    <span className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm leading-tight tabular-nums text-muted">
                      <span>{z.ziel}</span>
                      {z.weight != null && (
                        <span className="whitespace-nowrap font-bold text-fg">
                          {z.geschaetzt && <span className="font-medium text-muted">ca. </span>}
                          {fmtGewicht(z.weight)} kg
                          {z.plus != null && (
                            <span className="ml-1 text-xs text-info">+{fmtGewicht(z.plus)}</span>
                          )}
                        </span>
                      )}
                    </span>
                    <span className="mt-1 block break-words text-xs leading-tight text-muted">
                      {hanteln === 2 ? "Pro Hantel · " : hanteln === 1 ? "Eine Kurzhantel · " : ""}
                      {modell?.label ??
                        (z.ex.pattern === "cardio" ? z.ex.tag : MUSCLE_LABEL[m.primary])}
                    </span>
                  </span>
                  <ChevronRight className="shrink-0 text-accent-ink" size={20} aria-hidden />
                </Pressable>
              </li>
            );
          })}
        </ol>
        <Kicker className="border-t-2 border-dashed border-line-card px-4 py-2.5 text-3xs">
          {quelle}
          {session.edited ? " · angepasst" : ""}
        </Kicker>
      </section>

      <GuideSheet
        open={!!aktiv}
        onClose={() => setVorschau(null)}
        ex={aktiv?.ex ?? null}
        plan={
          aktiv && vorschau
            ? {
                itemId: aktiv.it.id,
                index: vorschau.index,
                anzahl: vorschau.liste.length,
                ziel:
                  aktiv.ziel +
                  (aktiv.weight == null
                    ? ""
                    : ` · ${aktiv.geschaetzt ? "ca. " : ""}${fmtGewicht(aktiv.weight)} kg`),
                why: aktiv.it.why,
                vergleich: aktiv.vergleich,
                vergleichAlt: aktiv.vergleichAlt,
                aktualisiert: vorschau.planId !== session.id,
                wechseln: (index) => setVorschau({ ...vorschau, index }),
              }
            : undefined
        }
      />

      {/* ATLAS sagt, warum heute diese Einheit — als Sprechblase. */}
      {session.briefing && <Sprechblase>{session.briefing}</Sprechblase>}

      <p className="px-1 text-sm text-muted">
        {locked ? "Die Einheit läuft." : "Zuerst kommt das Aufwärmen."}
      </p>

      {/* Umbauen — eine Zeile, darunter der Wunsch an ATLAS. */}
      {!locked && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <Pressable
              onClick={onEdit}
              className="flex min-h-11 items-center gap-2 rounded-pill border-dick border-rand bg-surface-1 px-4 font-display text-sm font-extrabold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
            >
              <Pencil size={16} aria-hidden /> Bearbeiten
            </Pressable>
            <Pressable
              onClick={() => onRegenerate()}
              // Nicht gesperrt: eine neue Anfrage bricht die laufende ab
              // (app/page.tsx, atlasAbort), es kann sich nichts stauen.
              className="flex min-h-11 items-center gap-2 rounded-pill border-dick border-rand bg-surface-1 px-4 font-display text-sm font-extrabold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
            >
              <RefreshCw
                size={16}
                aria-hidden
                className={regenerating ? "opacity-50" : undefined}
              />
              {regenerating ? "ATLAS ordnet an …" : "Neu ansetzen"}
            </Pressable>
            {spareSlot}
          </div>
          <WishBar onSubmit={(wish) => onRegenerate(wish)} />
        </div>
      )}
    </div>
  );
}

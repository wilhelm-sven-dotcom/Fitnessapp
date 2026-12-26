"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLeistenHoehe } from "@/components/layout/useLeistenHoehe";
import { SatzKorrektur } from "@/components/workout/SatzKorrektur";
import { ErgaenzungSheet } from "@/components/session/ErgaenzungSheet";
import { folgeGewicht, satzFeedback } from "@/lib/atlas/satzfeedback";
import { restVorschlag, ursprung } from "@/lib/atlas/weitertrainieren";
import { kurzhantelAnzahl } from "@/lib/equipment";
import { schontMuskeln } from "@/lib/erholung";
import { AtlasPanel } from "@/components/session/AtlasPanel";
import { BesetztSheet } from "@/components/session/BesetztSheet";
import { ExerciseStage } from "@/components/session/ExerciseStage";
import { abschlussLauf, LAUFBAND, laufText } from "@/lib/laufband";
import { FinishFlow } from "@/components/session/FinishFlow";
import { OverviewSheet } from "@/components/session/OverviewSheet";
import { ProgressHeader } from "@/components/session/ProgressHeader";
import { PulsPanel } from "@/components/session/PulsPanel";
import { Systemtimer } from "@/components/session/Systemtimer";
import { WatchEmpfang } from "@/components/workout/WatchEmpfang";
import { DockSlotContext } from "@/components/session/DockSlot";
import { CountdownMusik, RestCues } from "@/components/session/RestCues";
import { RestPanel } from "@/components/session/RestPanel";
import { SupersatzStart, SupersatzStatus } from "@/components/session/SupersatzPanel";
import { SessionEditSheet } from "@/components/home/SessionEditSheet";
import { SpotifyNowPlaying } from "@/components/spotify/SpotifyNowPlaying";
import { useSpotifyDuck } from "@/components/spotify/useSpotifyDuck";
import { ExercisePicker } from "@/components/workout/ExercisePicker";
import { GuideSheet } from "@/components/workout/GuideSheet";
import type { Modell } from "@/lib/life-fitness";
import { ReadinessGate } from "@/components/workout/ReadinessGate";
import { SessionComplete, type SiegerTafel } from "@/components/workout/SessionComplete";
import { WarmupPlayer } from "@/components/warmup/WarmupPlayer";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  useTraining,
  type SessionSummary,
} from "@/components/providers/TrainingProvider";
import {
  planZumStart,
  bereinigeSatzfolge,
  satzWeniger,
  cascadeWeight,
  clearActiveState,
  doneWorkSets,
  itemDone,
  itemExercise,
  kannSatzErgaenzen,
  korrigiereSatz,
  ladeTrainingsstand,
  nachPause,
  nextOpenItemIndex,
  nextSetPreview,
  partnerIndex,
  persistActiveState,
  prefillEntries,
  prescForItem,
  reconcileEntries,
  satzpauseSek,
  shiftRest,
  startScale,
  stufeFuerUebung,
  vollePause,
  workSetNo,
  type ActiveSessionState,
  type PrefillOpts,
  type PrescCtx,
  type RestState,
} from "@/lib/active-session";
import type { CoachReactAdjustment } from "@/lib/atlas/live-tool";
import { studioUebungen } from "@/lib/atlas/studio";
import { buildDebriefFacts, buildSessionTranscript } from "@/lib/atlas/transcript";
import { athletePersona, effectiveProfile } from "@/lib/athlete";
import { bandOfActive, regionOf, type Region } from "@/lib/phasen/band";
import { plattenNummern } from "@/lib/platte";
import { figurFor, type PhasenFigurDef } from "@/lib/phasen/figuren";
import {
  schoneRuecken,
  setItemSets,
  todayKey,
  type DailySession,
} from "@/lib/session-model";
import { modellPlan } from "@/lib/lf-uebernahme";
import { besetzt, besetztInPause, station, stationNachPause } from "@/lib/besetzt";
import { ortSignatur } from "@/lib/orte";
import { ohneGewichtsTipp } from "@/lib/active-session";
import { estimateRemainingMin, restSecFor } from "@/lib/session-time";
import { lernePause, ohnePausenmessung, pauseBestaetigt, starteSatzpause } from "@/lib/lernpausen";
import { aktiverSupersatz, ordneSupersatz, supersatzErsparnisSek, supersatzVorschlag } from "@/lib/supersaetze";
import { schoneMuskeln } from "@/lib/tagesplan";
import { isFilled, workSets } from "@/lib/stats";
import { pauseStufe, stufeHoch, stufeRunter, stressesInjury } from "@/lib/progression";
import { beatsRecord, exerciseRecords, recordUnit, setMetric } from "@/lib/records";
import { primeAudio } from "@/lib/beep";
import { Vorbelastung } from "@/components/session/Vorbelastung";
import { eigenerAbfall, leichtererStart, vorermuedung } from "@/lib/atlas/vorermuedung";
import { manuelleWahl } from "@/lib/swap-pool";
import { atlasKopf, atlasStrom, fehlerAus } from "@/lib/atlas/client";
import { toast } from "@/lib/toast";
import { success, tap } from "@/lib/haptics";
import { speak } from "@/lib/voice";
import { fmtGewicht, fmtSatz } from "@/lib/format";
import { cn } from "@/lib/utils";
import { warmupFor } from "@/lib/warmup";
import { ChevronLeft, ChevronRight, Flag } from "lucide-react";
import type { Exercise, ModellKey, Readiness, SetEntry, TrafficLight } from "@/lib/types";

type Boot = "loading" | "gate" | "none" | "running";

/** Ein optionaler Zusatz zum lokal berechneten nächsten Schritt. */
interface LiveCoachCall {
  itemId: string;
  setIdx: number;
  say: string;
  adjustment?: CoachReactAdjustment;
}

/** Textfeld mit Tastatur (Satzkarte, Notiz) — solange eins den Fokus hat,
 *  bleibt das Dock unsichtbar. */
const istFeld = (t: EventTarget | null) =>
  t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement;

/** Die Tastatur beeinflusst nur die Sichtbarkeit der Satzleiste. Beim
 * Fokussieren bleiben Karte, Übungslisten und Trainer unverändert. */
function TrainingsRahmen({ children }: { children: React.ReactNode }) {
  const [tippt, setTippt] = useState(false);
  const rahmen = useRef<HTMLDivElement>(null);
  // Beim Entfernen eines fokussierten Feldes feuert nicht jedes iPhone Blur.
  useEffect(() => {
    const feld = document.activeElement;
    setTippt(istFeld(feld) && !!rahmen.current?.contains(feld));
  }, [children]);
  return (
    <div
      ref={rahmen}
      data-testid="session-root"
      className={cn("space-y-3", tippt && "[&>.satzleiste]:invisible")}
      style={{ paddingBottom: "calc(var(--satz-h, 0px) + 12px)" }}
      onFocus={(e) => {
        // Diktat in einem separaten Portal liegt außerhalb dieses Rahmens.
        if (istFeld(e.target) && e.currentTarget.contains(e.target)) setTippt(true);
      }}
      onBlur={(e) => {
        if (istFeld(e.target)) setTippt(false);
      }}
    >
      {children}
    </div>
  );
}

/** Kosten-Deckel: mehr Live-Reaktionen braucht keine Einheit. */
const COACH_CALL_CAP = 40;

function doneSetsFor(st: ActiveSessionState, itemId: string): number {
  return workSets(st.entries[itemId] ?? []).filter(isFilled).length;
}

/**
 * Der Fokus-Stepper: EINE Übung auf der Bühne, Check-in → Aufwärmen →
 * Übungen → Abschluss als Phasen. Jeder Commit persistiert lokal
 * (crash-sicheres Resume); die Übersicht springt, der Editor baut um.
 */
export function SessionRunner() {
  const router = useRouter();
  const {
    todaySession,
    activeGym,
    equip,
    nurStudio,
    setTodaySession,
    allLib,
    has,
    log,
    body,
    lastPerf,
    lastPerfRelated,
    daysAgo,
    settings,
    todayReadiness,
    setReadiness,
    lastBackRed,
    rueckenHeute,
    backSpareToday,
    setBackSpareToday,
    saveActiveSession,
    amendLastDebrief,
    discardActive,
    weightStep,
    hantelStep,
    saving,
    exerciseNotes,
    disabledExercises,
    heuteDeaktiviert,
    geschont,
    phase,
  } = useTraining();

  const [active, setActive] = useState<ActiveSessionState | null>(null);
  const [boot, setBoot] = useState<Boot>("loading");
  const [complete, setComplete] = useState<SessionSummary | null>(null);
  // Piktogramm-Pose der Einheit — VOR dem Save berechnet (danach ist active weg).
  const [completeFigur, setCompleteFigur] = useState<PhasenFigurDef | null>(null);
  const [completeRegion, setCompleteRegion] = useState<Region | undefined>(undefined);
  // Rekord-Tafel des Sieger-Moments — ebenfalls VOR dem Save (recordMap kennt
  // nur das Archiv; nach dem Save wäre die eigene Studie schon der Rekord).
  const [completeSieger, setCompleteSieger] = useState<SiegerTafel | null>(null);
  /** Gemessene Höhe des Docks (0 = leer) — siehe Wirt unten. */
  const dockRef = useLeistenHoehe("--satz-h");
  /** Ziel für „Satz eintragen“ (Portal aus der Satzkarte). */
  const [slotEl, setSlotEl] = useState<HTMLDivElement | null>(null);
  // Kopf-Kondensation: erst wenn der Sentinel überscrollt ist, bekommt der
  // haftende Fortschrittskopf Glass + Hairline (sonst nackte Zeile im Inhalt).
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [condensed, setCondensed] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [anleitung, setAnleitung] = useState<{ itemId: string; exId: string; modelle: Modell[] } | null>(null);
  const [swapOpen, setSwapOpen] = useState(false);
  const [besetztId, setBesetztId] = useState<string | null>(null);
  const [korrektur, setKorrektur] = useState<{ id: string; index: number } | null>(null);
  const [ergaenzen, setErgaenzen] = useState(false);
  const [umfangOffen, setUmfangOffen] = useState(false);
  const [auswahl, setAuswahl] = useState<{ ex: Exercise; modell?: ModellKey } | null>(null);
  const [uhrAktiv, setUhrAktiv] = useState(false);
  const [pulsOffen, setPulsOffen] = useState(false);
  const [timerOffen, setTimerOffen] = useState(false);
  const [puls, setPuls] = useState<number | null>(null);

  // Refs für Handler, die frischen State brauchen, ohne pro Render neu zu binden.
  const activeRef = useRef<ActiveSessionState | null>(null);
  const undoMeldung = useRef<number | null>(null);
  const entferneUndo = () => {
    if (undoMeldung.current !== null) toast.dismiss(undoMeldung.current);
    undoMeldung.current = null;
  };
  useEffect(() => entferneUndo, []);
  useEffect(() => { if (uhrAktiv) entferneUndo(); }, [uhrAktiv]);
  const committedRef = useRef<Set<string>>(new Set());
  const recordCelebratedRef = useRef<Set<string>>(new Set());

  // ── ATLAS live: Der nächste Schritt ist sofort sichtbar.
  //    Debounce lässt RIR/Gewichts-Nachträge einfließen. Die
  //    Generation invalidiert wartende UND laufende Anfragen. ──
  const [coachCall, setCoachCall] = useState<LiveCoachCall | null>(null);
  const coachGenRef = useRef(0);
  const coachTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coachPendingRef = useRef<{ itemId: string; setIdx: number } | null>(null);
  const coachCountRef = useRef(0);
  const coachOffRef = useRef(false); // Route meldete configured:false

  const byId = useMemo(() => new Map(allLib.map((e) => [e.id, e])), [allLib]);
  const recordMap = useMemo(
    () => new Map(exerciseRecords(log).map((r) => [r.exId, r] as const)),
    [log],
  );

  const commit = (st: ActiveSessionState | null) => {
    const alt = activeRef.current;
    if (st !== alt) entferneUndo();
    if (st && alt && (st.phase !== alt.phase ||
      st.session.items[st.currentIndex]?.id !== alt.session.items[alt.currentIndex]?.id)) {
      st = ohnePausenmessung(st);
    }
    activeRef.current = st;
    setActive(st);
    if (st) void persistActiveState(st);
  };
  const patch = (fn: (st: ActiveSessionState) => ActiveSessionState) => {
    const cur = activeRef.current;
    if (cur) commit(fn(cur));
  };

  // Die Satzpause lebt mit ihrer Endzeit im Live-Stand (übersteht ein
  // Neuladen). Der Sekundentakt läuft in RestPanel und RestCues — diese
  // Seite rendert dadurch nicht mehr jede Sekunde neu.
  const rest = active?.rest ?? null;
  const setRest = (
    next: RestState | null | ((r: RestState | null) => RestState | null),
  ) =>
    patch((s) => {
      const cur = s.rest ?? null;
      const val = typeof next === "function" ? next(cur) : next;
      if (val === cur) return s;
      if (val) return { ...s, rest: val };
      const { rest: _weg, ...ohne } = s;
      void _weg;
      return ohne;
    });

  const pause = pauseStufe(daysAgo);
  const supersatzErlaubt = !phase.due && !phase.returning;
  const scale = useMemo(
    () => startScale(settings, active?.readiness ?? null),
    [settings, active?.readiness],
  );
  // Im Schonmodus gilt die Grenze schon bei der ersten Vorbelegung,
  // nicht erst für die Empfehlungen nach dem ersten Arbeitssatz.
  const ruhig = !!active?.backSafe || phase.returning || phase.due || active?.session.variant === "reset";
  const gewichtsSkala = useMemo(() => ruhig ? { ...scale, cap: true } : scale, [ruhig, scale]);
  // EINE Profil-Quelle für Startgewichts-Schätzung + Coach-Persona.
  const profile = useMemo(() => effectiveProfile(settings, body), [settings, body]);
  const prefillOpts = (variant: DailySession["variant"]): PrefillOpts => ({
    allLib,
    lastPerf,
    daysAgo,
    weightStep,
    hantelStep,
    scale: gewichtsSkala,
    variant,
    profile,
  });

  // Letzte Leistung der AKTUELLEN Übung einmal je (Übung, Log) rechnen —
  // vorher scannte jeder Render das ganze Log dreifach.
  const curModell = active?.session.items[active.currentIndex]?.modell;
  const curExId = active
    ? (active.session.items[active.currentIndex]?.exerciseId ?? null)
    : null;
  const curLp = useMemo(
    () => (curExId ? lastPerf(curExId, curModell) : null),
    [lastPerf, curExId, curModell],
  );
  // Ersatz-Historie einer verwandten Übung — nur wenn es die Übung selbst
  // noch nie gab. Reine Anzeige (siehe RelatedPerf), nie Grundlage der
  // Gewichtsempfehlung.
  const curRel = useMemo(
    () => (curExId && !curLp ? lastPerfRelated(curExId) : null),
    [lastPerfRelated, curExId, curLp],
  );
  // Name der nächsten OFFENEN Übung für den Knopf der Bühne — genau dorthin
  // springt „Weiter“; null, wenn danach der Abschluss kommt.
  const nextExName = useMemo(() => {
    if (!active) return null;
    const n = nextOpenItemIndex(active, active.currentIndex, byId);
    if (n == null || n === active.currentIndex) return null;
    return byId.get(active.session.items[n].exerciseId)?.name ?? null;
  }, [active, byId]);

  // Eine Rechenvorschrift für Vorschläge: Bühne und Pausen-Vorschau.
  const prescCtx = useMemo<PrescCtx>(
    () => ({ lastPerf, profile, pause, scale: gewichtsSkala, weightStep, hantelStep }),
    [lastPerf, profile, pause, gewichtsSkala, weightStep, hantelStep],
  );
  // Was nach der Pause kommt — neu nur bei neuem Satz oder geändertem
  // Protokoll, nicht jede Sekunde des Countdowns.
  const danachId = active && rest ? stationNachPause(active, byId) : undefined;
  const restNext = useMemo(() => {
    if (!active || !rest) return null;
    // Bei „Belegt“ oder manuellem Wechsel bleibt die Uhr am eingetragenen
    // Satz. Die Vorschau zeigt schon die neu ausgewählte Station.
    if (danachId && danachId !== rest.itemId && active.session.items[active.currentIndex]?.id === danachId) {
      const gewaehlt = nextSetPreview({
        entries: active.entries, session: { ...active.session, supersatz: undefined },
      }, danachId, byId, prescCtx);
      return gewaehlt.kind === "satz" ? { ...gewaehlt, gleich: false } : gewaehlt;
    }
    return nextSetPreview(active, rest.itemId, byId, prescCtx);
  }, [active, rest, danachId, byId, prescCtx]);

  // Schnell-Tausch und Ergänzen nutzen dieselbe Auswahl wie der Planeditor.
  // Nur beim Öffnen die vollständige Geräteliste aufbauen.
  const tauschPlan = active?.session;
  const platz = active?.phase === "exercise" ? active.session.items[active.currentIndex] : null;
  const tauschId = active && platz && !doneSetsFor(active, platz.id) ? platz.id : null;
  const wahl = useMemo(() => {
    if (!tauschPlan || !(ergaenzen || auswahl || (swapOpen && tauschId))) return null;
    return manuelleWahl(tauschPlan, swapOpen ? tauschId : null, allLib, has, heuteDeaktiviert, activeGym,
      { geschont, backSafe: active?.backSafe, injuries: profile?.injuries });
  }, [tauschPlan, tauschId, swapOpen, ergaenzen, auswahl, active?.backSafe, allLib, has,
    heuteDeaktiviert, activeGym, geschont, profile]);

  /** Frisch starten: Tagesform-Skalierung einfrieren, Sätze vorbelegen. */
  const begin = (readiness?: Readiness, spare?: boolean) => {
    // Beim Bestätigen des Check-ins auch auf Touchgeräten direkt freigeben.
    primeAudio();
    const amOrt = todaySession && activeGym?.nurLifeFitness
      ? modellPlan(todaySession, activeGym, disabledExercises) : todaySession;
    const base = amOrt && schoneMuskeln(amOrt, allLib, geschont);
    if (!base || base.completedAt || base.date !== todayKey()) {
      setBoot("none");
      return;
    }
    const r = readiness ?? todayReadiness ?? undefined;
    const sc = startScale(settings, r ?? null);
    const backSafe =
      base.variant === "reset" || lastBackRed || rueckenHeute || (spare ?? backSpareToday);
    const known = {
      ...base,
      ...(activeGym?.nurLifeFitness ? {ort: {
        id: activeGym.id, name: activeGym.name, sig: ortSignatur(activeGym, disabledExercises),
      }} : {}),
      items: base.items.filter((it) => byId.has(it.exerciseId)),
    };
    if (known.items.length === 0) {
      setBoot("none");
      return;
    }
    // Rückenschonung als harte Grenze: meldet erst der Check-in „Rücken
    // schlecht“ (oder hat ATLAS die Schonung nicht umgesetzt), werden
    // rückenkritische Übungen jetzt getauscht. Bisher änderte der Check-in
    // nur das Aufwärmen.
    let basis = known;
    if (backSafe && base.variant !== "reset") {
      const schon = schoneRuecken(known, allLib, has, heuteDeaktiviert);
      // schoneRuecken erhält die letzte Übung im Plan, damit der Nutzer
      // sie bearbeiten kann. Eine kritische Übung dann nicht automatisch starten.
      if (schon.session.items.some((it) => {
        const ex = byId.get(it.exerciseId);
        return ex && stressesInjury(ex, "rücken");
      })) {
        toast("Mit Rückenschonung fehlt eine passende Übung. Bitte tausche sie unter Bearbeiten.", { duration: 6000 });
        setBoot("none");
        return;
      }
      const n = schon.getauscht.length + schon.gestrichen.length;
      if (n > 0) {
        basis = schon.session;
        setTodaySession(schon.session);
        toast(
          n === 1
            ? "Rücken wird geschont: eine Übung angepasst."
            : `Rücken wird geschont: ${n} Übungen angepasst.`,
        );
      }
    }
    const session = planZumStart(basis, allLib, has, sc, settings.timeBudgetMin, backSafe, supersatzErlaubt);
    if (base.supersatz && !session.supersatz) {
      toast("Heute trainierst du die Übungen einzeln mit voller Pause.");
    }
    const entries = prefillEntries(session, {
      allLib,
      lastPerf,
      daysAgo,
      weightStep,
      hantelStep,
      scale: backSafe || !supersatzErlaubt ? { ...sc, cap: true } : sc,
      profile,
    });
    const st: ActiveSessionState = {
      session,
      entries,
      currentIndex: 0,
      phase: "warmup",
      startedAt: new Date().toISOString(),
      backSafe,
      schemaVersion: 1,
    };
    if (r) st.readiness = r;
    commit(st);
    setBoot("running");
  };
  const beginRef = useRef(begin);
  beginRef.current = begin;

  // Boot: gespeicherte Einheit (<6 h) nahtlos fortsetzen, sonst frisch starten
  // (mit Check-in, wenn Autoregulation an und heute noch keiner passiert ist).
  useEffect(() => {
    // Auch nach erneutem Mount im Strict Mode muss eine aktive Ladeanfrage bleiben.
    let alive = true;
    void ladeTrainingsstand(nurStudio ? activeGym : null, disabledExercises).then(({ laufend: saved, offen: liegt }) => {
      if (!alive) return;
      // Eine liegengebliebene Einheit mit Sätzen darf nicht überschrieben
      // werden: erst auf Heute speichern oder verwerfen.
      if (!saved && liegt) {
        setBoot("none");
        return;
      }
      if (saved) {
        const items = saved.session.items.filter((it) => byId.has(it.exerciseId));
        if (items.length > 0) {
          const st: ActiveSessionState = {
            ...saved,
            session: { ...saved.session, items },
            currentIndex: Math.min(saved.currentIndex, items.length - 1),
          };
          // Bereits protokollierte Sätze nicht erneut als „frisch" feiern.
          for (const [itemId, sets] of Object.entries(st.entries)) {
            sets.forEach((s, i) => {
              if (s.reps !== "" && s.reps != null)
                committedRef.current.add(`${itemId}:${i}`);
            });
          }
          commit(st);
          setBoot("running");
          return;
        }
        void clearActiveState();
      }
      const t = todaySession;
      if (!t || t.completedAt || t.date !== todayKey() || t.items.length === 0) {
        setBoot("none");
        return;
      }
      if (settings.autoregOn && !todayReadiness) {
        setBoot("gate");
        return;
      }
      beginRef.current();
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ohne startbare Einheit gehört der Nutzer auf die Startseite.
  useEffect(() => {
    if (boot === "none") router.replace("/");
  }, [boot, router]);

  // Display-Wachhalten läuft jetzt app-weit in der AppShell (settings.keepAwake).

  // Spotify beim Countdown nur auf Wunsch kurz leiser (Pause, Aufwärmen,
  // Halteübungen und Ausdauer). Der Hook stellt die Lautstärke wieder her.
  const { duckFor } = useSpotifyDuck(settings.duckSpotify === true && settings.cueVolume !== 0);

  // Aufwärm-Drills: deterministisch je (Einheit, Tag) — Seed aus startedAt,
  // damit Reload und Re-Render exakt dieselbe Liste sehen (Rotation ohne
  // Zufall); Tagesform/Rücken/Equipment fließen in die RAMP-Auswahl ein.
  const warmupDrills = useMemo(
    () =>
      active && active.phase === "warmup"
        ? warmupFor(active.session.items, allLib, {
            readiness: active.readiness,
            backSafe: active.backSafe,
            lastBackRed,
            bike: !!settings.bikeWarmup,
            has,
            nurStudio,
            disabled: heuteDeaktiviert,
            injuries: profile.injuries,
            seed: active.startedAt.slice(0, 10),
          })
        : [],
    [active, allLib, lastBackRed, settings.bikeWarmup, has, nurStudio, heuteDeaktiviert, profile.injuries],
  );

  // Beobachtet den 1-px-Sentinel über dem Kopf (Muster FigurePanel) —
  // Deps decken das (Re-)Mounten des Baums ab: der Sentinel existiert erst
  // in der Übungs-Phase (Check-in/Aufwärmen rendern andere Bäume).
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(([entry]) =>
      setCondensed(!entry.isIntersecting),
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [boot, complete, active?.phase]);

  // Deep-Link / PWA-Relaunch mitten ins Training: ohne User-Geste bleibt der
  // AudioContext suspended und die Pausen-Beeps wären stumm. Der ERSTE Tap
  // irgendwo entsperrt Audio + Speech (gleiches Muster wie im WarmupPlayer).
  useEffect(() => {
    const prime = () => {
      primeAudio();
      try {
        window.speechSynthesis?.resume();
      } catch {
        /* Speech optional */
      }
      document.removeEventListener("pointerdown", prime);
      document.removeEventListener("keydown", prime);
    };
    document.addEventListener("pointerdown", prime);
    document.addEventListener("keydown", prime);
    return () => {
      document.removeEventListener("pointerdown", prime);
      document.removeEventListener("keydown", prime);
    };
  }, []);

  // Pausen-Countdown: hörbar ohne Blick aufs Display (Tick in den letzten
  // 3 s, fallender Dreiklang bei 0) — siehe RestCues im Dock. Kein Auto-Unmount: das
  // Dock bleibt als „Pause vorbei" stehen, bis der Nutzer weitermacht (+15 s
  // startet neu, Weiter räumt weg).

  /* ── Satz-Handler ── */

  const setField = (
    itemId: string,
    i: number,
    field: keyof SetEntry,
    val: string | number | boolean | undefined,
  ) => {
    patch((st) => {
      const cur = st.entries[itemId] ?? [];
      if (!cur[i]) return st;
      const next =
        field === "weight" && typeof val === "string"
          ? cascadeWeight(cur, i, val)
          : cur.map((s, j) => (j === i ? { ...s, [field]: val } : s));
      if ((field === "weight" && val !== cur[i].weight) || (field === "reps" && !val))
        st = ohneGewichtsTipp(st, itemId, i);
      if (field === "reps" && !val) {
        delete next[i].erfasstAm;
        delete next[i].streckeM;
        st = ohnePausenmessung(st);
        for (const j of [i, i + 1]) {
          if (next[j]?.pauseDavorSek != null) {
            next[j] = { ...next[j] };
            delete next[j].pauseDavorSek;
            delete next[j].pauseAtlas;
          }
        }
      }
      const zurueck = field === "reps" && !cur[i].warmup && !cur[i].reps && !!val;
      if (zurueck) next[i].erfasstAm = Date.now();
      return {
        ...st,
        entries: { ...st.entries, [itemId]: next },
        zurueckgestellt: zurueck
          ? st.zurueckgestellt?.filter(id => id !== itemId)
          : st.zurueckgestellt,
      };
    });
  };

  /* ── ATLAS live: KI-Reaktion je Satz (Cap, Debounce, Generation) ── */

  const persona = useMemo(
    () => athletePersona(profile, settings.userName),
    [profile, settings.userName],
  );

  const cancelCoachCall = () => {
    coachGenRef.current += 1;
    if (coachTimerRef.current) clearTimeout(coachTimerRef.current);
    coachTimerRef.current = null;
    coachPendingRef.current = null;
  };

  const feedbackFuer = (st: ActiveSessionState, itemId: string, index: number) => {
    const it = st.session.items.find(it => it.id === itemId);
    const base = it && byId.get(it.exerciseId);
    if (!it || !base) return null;
    const ex = itemExercise(base, it);
    const sets = st.entries[itemId] ?? [];
    const schonen = !!it.trotzSchonung || !!vorermuedung(st, itemId, byId)?.deutlich || st.backSafe || !!pause || !!scale.cap || scale.loadMult < 1 ||
      phase.returning || phase.due || st.session.variant === "reset" || !schontMuskeln(ex, geschont);
    return satzFeedback(ex, sets, index, stufeFuerUebung(ex, prescCtx), {
      schonen, pruefung: st.session.variant === "exam", tipps: st.gewichtTipps?.[itemId],
      vergleich: !schonen && !it.einmalig && activeGym && (!st.session.variant || st.session.variant === "normal") &&
        !st.session.supersatz?.includes(itemId) && (!st.session.ort ||
          st.session.ort.sig === ortSignatur(activeGym, disabledExercises))
        ? { log, ort: activeGym, hinweis: exerciseNotes[ex.id], jetzt: Date.now() } : undefined,
      wechsel: st.session.items[st.currentIndex]?.id !== itemId || (!!st.rest && partnerIndex(st, itemId, byId) != null),
      rekord: !!sets[index] && beatsRecord(ex, sets[index], recordMap.get(ex.id) ?? null),
    });
  };

  const requestCoachCall = async (itemId: string, setIdx: number) => {
    const st = activeRef.current;
    if (!st || st.phase !== "exercise" || st.session.items[st.currentIndex]?.id !== itemId ||
        st.session.variant === "exam" || st.session.variant === "reset" || st.backSafe ||
        phase.returning || phase.due || settings.coachLive === false || coachOffRef.current) return;
    if (coachCountRef.current >= COACH_CALL_CAP) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const item = st.session.items.find((it) => it.id === itemId);
    const ex = item ? byId.get(item.exerciseId) : undefined;
    const set = st.entries[itemId]?.[setIdx];
    if (!item || !ex || !set || set.warmup || ex.pattern === "cardio") return;
    if (!isFilled(set) || item.trotzSchonung || !schontMuskeln(ex, geschont)) return;
    if (feedbackFuer(st, itemId, setIdx)?.pausePlus || vorermuedung(st, itemId, byId) ||
        eigenerAbfall(st, itemId, byId)) return;
    // Beim Wechsel gehört der nächste Satz zur anderen Übung. Die lokale
    // Rückmeldung bleibt beim gerade bewegten Gewicht der richtigen Station.
    if (partnerIndex(st, itemId, byId) != null || st.rest?.anpassung) return;
    // Bei maximaler Anstrengung und Entlastung bleibt der lokale, auf
    // diese Situation abgestimmte Hinweis im Panel.
    if (set.rir === 0 || set.intensity === 5 || scale.cap || scale.loadMult < 1 || pause) return;
    coachCountRef.current += 1;
    const transcript = buildSessionTranscript({
      state: st,
      allLib,
      itemId,
      setIdx,
      records: recordMap,
      exerciseNotes,
      weightStep: stufeFuerUebung(ex, prescCtx),
    });
    const gen = coachGenRef.current;
    try {
      const res = await fetch("/api/atlas/set", {
        method: "POST",
        headers: atlasKopf(),
        body: JSON.stringify({ transcript, persona }),
      });
      const data = (await res.json().catch(() => null)) as
        | {
            ok?: boolean;
            call?: { say?: string; adjustment?: CoachReactAdjustment };
            configured?: boolean;
            fehler?: unknown;
          }
        | null;
      // Ohne Schlüssel oder ohne gültigen Zugangscode hilft kein weiterer
      // Versuch in dieser Einheit: nicht nach jedem Satz erneut fragen.
      if (!data?.ok) {
        const art = fehlerAus(res.status, data);
        if (art === "aus" || art === "zugang" || art === "schluessel") coachOffRef.current = true;
        return;
      }
      // Inzwischen neuer Satz/Sprung? Dann verfällt die Antwort.
      const jetzt = activeRef.current;
      if (gen !== coachGenRef.current || !jetzt || jetzt.phase !== "exercise" ||
          jetzt.session !== st.session || jetzt.entries !== st.entries ||
          jetzt.session.items[jetzt.currentIndex]?.id !== itemId) return;
      if (!data?.ok || !data.call?.say) return;
      const feedback = feedbackFuer(jetzt, itemId, setIdx);
      const adjustment = data.call.adjustment;
      // Die Zahlen und die Richtung stammen nur aus der lokalen Berechnung.
      // Ein ergänzender Technikhinweis darf keine zweite Last vorgeben.
      if (feedback?.schritt && /\b(?:kg|kilo(?:gramm)?|steigere?\w*|erhöh\w*|senk\w*|reduzier\w*|schwerer|leichter|mehr gewicht|weniger gewicht|drauflegen|auflegen)\b/i.test(data.call.say)) return;
      // Eine späte Antwort darf den sofort angebotenen Knopf weder entfernen
      // noch dessen Last ändern. Die lokale Prüfung gilt auch für Online-Tipps.
      if (!feedback || (adjustment?.kind === "weight"
          ? adjustment.value !== feedback.vorschlag
          : feedback.vorschlag != null)) return;
      if (adjustment?.kind === "rest" &&
          (jetzt.rest?.itemId !== itemId || jetzt.rest.setIdx !== setIdx)) return;
      const call: LiveCoachCall = { itemId, setIdx, say: data.call.say, adjustment };
      setCoachCall(call);
      if (settings.voiceCues && !feedback.schritt) speak(call.say);
    } catch {
      /* Panel bleibt bei der deterministischen Zeile */
    }
  };

  /** Nach einem Satz-Commit die KI-Reaktion planen — der Debounce lässt
   *  RIR-/Gewichts-Nachträge desselben Satzes noch einfließen. */
  const scheduleCoachCall = (itemId: string, setIdx: number) => {
    setCoachCall(null);
    cancelCoachCall();
    coachPendingRef.current = { itemId, setIdx };
    coachTimerRef.current = setTimeout(() => {
      coachTimerRef.current = null;
      coachPendingRef.current = null;
      void requestCoachCall(itemId, setIdx);
    }, 2000);
  };

  /** RIR/Intensität/Gewicht auf einen Satz mit wartender Anfrage → schieben. */
  const setFieldEffort = (
    itemId: string,
    i: number,
    field: keyof SetEntry,
    val: string | number | boolean | undefined,
  ) => {
    setField(itemId, i, field, val);
    if (field === "rir" && val === 0) {
      patch(st => st.rest?.itemId === itemId && st.rest.setIdx === i
        ? vollePause(st, byId)
        : st);
    }
    const rest = activeRef.current?.rest;
    if (rest && rest.itemId === itemId && rest.setIdx === i) scheduleCoachCall(itemId, i);
    else {
      cancelCoachCall();
      setCoachCall(null);
    }
  };

  // Aufräumen beim Verlassen; Bühnenwechsel macht die alte Ansage gegenstandslos.
  useEffect(() => cancelCoachCall, []);
  useEffect(() => {
    cancelCoachCall();
    setCoachCall(null);
  }, [active?.currentIndex]);
  // Nach folgenreichen Wechseln wieder mit dem aktuellen Satz beginnen.
  // Eingaben, Korrekturen und die laufende Uhr verschieben die Ansicht nicht.
  const pausenSatz = active?.rest && active.rest.itemId + "/" + active.rest.setIdx;
  useEffect(() => {
    if (active?.phase === "exercise" || active?.phase === "finish") window.scrollTo(0, 0);
  }, [active?.phase, active?.currentIndex, pausenSatz]);

  const onReps = (itemId: string, i: number, oldVal: string, val: string) => {
    setFieldEffort(itemId, i, "reps", val);
    if (!val) {
      committedRef.current.delete(`${itemId}:${i}`);
      setRest(r => r?.itemId === itemId && r.setIdx === i ? null : r);
    }
    if ((oldVal !== "" && oldVal != null) || val === "" || val == null) return;
    // Erst-Commit dieses Satzes: Pause starten, Moment feiern.
    const ck = `${itemId}:${i}`;
    if (committedRef.current.has(ck)) return;
    committedRef.current.add(ck);
    const st = activeRef.current;
    const set = st?.entries[itemId]?.[i];
    const item = st?.session.items.find((it) => it.id === itemId);
    const ex = item ? byId.get(item.exerciseId) : undefined;
    if (!st || !set || !ex || set.warmup || ex.pattern === "cardio") return;
    const rec = recordMap.get(ex.id) ?? null;
    if (rec && beatsRecord(ex, set, rec) && !recordCelebratedRef.current.has(itemId)) {
      recordCelebratedRef.current.add(itemId);
      success();
      if (settings.voiceCues) speak("Neuer Rekord. Den nimmt dir keiner.");
    } else {
      tap("satz");
    }
    // Direkt vorm Pausenstart wecken — der Countdown tönt dann auch aus Timern.
    primeAudio();
    setBesetztId(null);
    const pauseSek = satzpauseSek(st, itemId, ex, byId);
    const normal = (!st.session.variant || st.session.variant === "normal") &&
      !st.session.supersatz?.includes(itemId) && !st.backSafe && !pause && !phase.returning &&
      !phase.due && !scale.cap && scale.loadMult >= 1 &&
      activeGym && (!st.session.ort || st.session.ort.sig === ortSignatur(activeGym, disabledExercises));
    const plus = normal && !item?.einmalig
      ? lernePause(log, ex, activeGym, exerciseNotes[ex.id], st.entries[itemId], i, Date.now(), st.readiness)
      : undefined;
    commit(starteSatzpause(st, itemId, i, pauseSek, plus));
    scheduleCoachCall(itemId, i);
  };

  /* ── Navigation ── */

  const uhrOffen = () => {
    if (!uhrAktiv) return false;
    toast("Bestätige die Zeit oder setze die Stoppuhr zurück, bevor du wechselst.");
    return true;
  };

  const nextOpenIndex = (): number | null => {
    const st = activeRef.current;
    return st ? nextOpenItemIndex(st, st.currentIndex, byId) : null;
  };

  const goNext = () => {
    if (uhrOffen()) return;
    tap();
    const st = activeRef.current;
    if (st?.rest && st.session.items[st.currentIndex]?.id === st.rest.itemId &&
        partnerIndex(st, st.rest.itemId, byId) != null) {
      commit(nachPause(st, byId));
      return;
    }
    const n = nextOpenIndex();
    if (n == null) {
      // Abschluss-Phase hat kein Dock — stehende Pause nicht mitnehmen.
      setRest(null);
      patch((s) => ({ ...s, phase: "finish" }));
    } else patch((s) => ({ ...s, currentIndex: n }));
  };

  const goPrev = () => {
    if (uhrOffen()) return;
    tap();
    patch((s) => ({ ...s, currentIndex: Math.max(0, s.currentIndex - 1) }));
  };

  /** Umbau mitten in der Einheit: Session ersetzen, Protokoll abgleichen. */
  const applyEdit = (next: DailySession): boolean => {
    // Auch nach einem verspäteten Picker-Klick zählt das aktuelle Protokoll.
    const st = activeRef.current;
    if (!st) return false;
    const nextById = new Map(next.items.map(it => [it.id, it]));
    const replaced = st.session.items.filter(it => {
      const neu = nextById.get(it.id);
      return !neu || neu.exerciseId !== it.exerciseId || neu.modell !== it.modell;
    });
    if (replaced.some((it) => doneSetsFor(st, it.id) > 0)) {
      toast("Bereits protokollierte Übungen bleiben im Training.");
      return false;
    }

    // Nach dem Leeren eines Satzes gehören Pause und Hinweise zur alten Übung.
    const currentId = st.session.items[st.currentIndex]?.id;
    for (const it of replaced) {
      recordCelebratedRef.current.delete(it.id);
      st.entries[it.id]?.forEach((_, i) => committedRef.current.delete(`${it.id}:${i}`));
      if (it.id === currentId || it.id === coachPendingRef.current?.itemId) {
        cancelCoachCall();
        setCoachCall(null);
      }
    }
    next = ordneSupersatz(next, byId, !!st.session.supersatz);
    const getrennt = st.session.supersatz && !next.supersatz;
    const movedTo = next.items.findIndex((it) => it.id === currentId);
    const pause = getrennt ? vollePause(st, byId).rest : st.rest;
    commit({
      ...bereinigeSatzfolge(st, next),
      session: next,
      vorZusatz: ursprung(st, next),
      currentIndex: movedTo >= 0 ? movedTo : Math.max(0, Math.min(next.items.length - 1, st.currentIndex)),
      rest: replaced.some((it) => it.id === st.rest?.itemId) ? undefined : pause,
      supersatzBereit: getrennt ? undefined : st.supersatzBereit,
      zurueckgestellt: st.zurueckgestellt?.filter(id => !replaced.some(t => t.id === id)),
      entries: reconcileEntries(st.entries, st.session, next, prefillOpts(next.variant)),
    });
    // Jeder Umbau ändert das Transkript. Es darf keine alte Reaktion übrigbleiben.
    cancelCoachCall();
    setCoachCall(null);
    const rest = activeRef.current?.rest;
    if (rest) scheduleCoachCall(rest.itemId, rest.setIdx);
    // Heute-Karte spiegelt die real trainierte Fassung.
    setTodaySession(next);
    return true;
  };

  /** Schnell-Tausch vor dem ersten Arbeitssatz mit frischer Vorbelegung. */
  const quickSwap = (id: string, modell?: ModellKey, bestaetigt = false) => {
    const st = activeRef.current;
    const it = st?.session.items[st.currentIndex];
    const nx = byId.get(id);
    setSwapOpen(false);
    if (!st || !it || !nx || !wahl || st.session !== tauschPlan || it.id !== tauschId) return;
    const plan = wahl.waehlen(id, modell, bestaetigt);
    if (plan === st.session || !applyEdit(plan)) return;
    tap();
    ruecknahmeAnbieten(`Getauscht: ${nx.name}`, st);
  };

  /* ── Abschluss ── */

  /** ATLAS-Debrief streamen: ersetzt die deterministischen Zeilen im
   *  Sieger-Moment und wird nach Abschluss an die gespeicherte Einheit
   *  geschrieben (bleibt so für Verlauf + Cloud stabil). */
  const streamDebrief = async (state: ActiveSessionState, summary: SessionSummary) => {
    if (settings.coachLive === false) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const toLines = (t: string) =>
      t
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 3);
    let facts: string;
    try {
      facts = buildDebriefFacts({ state, allLib, summary });
    } catch {
      return; // die festen Zeilen bleiben stehen
    }
    const studioIds = nurStudio
      ? studioUebungen(has, heuteDeaktiviert, {
          backSafe: state.backSafe || state.backTraffic === "red",
          injuries: profile.injuries,
        }).map((e) => e.id)
      : undefined;
    const erg = await atlasStrom(
      "/api/atlas/debrief",
      { facts, persona, studioIds },
      {
        beiText: (bisher) => {
          const lines = toLines(bisher);
          if (lines.length) setComplete((c) => (c ? { ...c, debrief: lines } : c));
        },
      },
    );
    const lines = toLines(erg.text);
    // Nur eine vollständige Antwort bleibt: ist der Strom abgerissen oder hat
    // ATLAS abgelehnt, kommen die festen Zeilen zurück.
    if (erg.ok && lines.length >= 2) amendLastDebrief(lines);
    else setComplete((c) => (c ? { ...c, debrief: summary.debrief } : c));
  };

  const doSave = async (backTraffic: TrafficLight | null, note: string) => {
    const st = activeRef.current;
    if (!st) return;
    cancelCoachCall();
    setCoachCall(null);
    const final: ActiveSessionState = { ...st, backTraffic, note };
    // Figur für den Sieger-Moment VOR dem Save wählen (active ist danach weg):
    // die Hauptübung trägt das Poster der Studie ohne Maximum.
    const hauptEx = final.session.items[0]
      ? byId.get(final.session.items[0].exerciseId)
      : undefined;
    setCompleteFigur(hauptEx ? figurFor(hauptEx) : null);
    setCompleteRegion(hauptEx ? regionOf(hauptEx) : undefined);
    // Tafel des Maximums: bester rekordschlagender Arbeitssatz der Studie.
    // recordMap kennt nur das Archiv — die laufende Studie ist noch nicht im
    // Log, `best` ist also genau die Marke, die es zu schlagen galt. Bei
    // mehreren Maxima gewinnt der größte RELATIVE Sprung (kg-e1RM, Wdh und
    // Sekunden sind absolut nicht vergleichbar).
    let sieger: SiegerTafel | null = null;
    let siegerSprung = 0;
    const nummern = plattenNummern(log);
    for (const it of final.session.items) {
      const ex = byId.get(it.exerciseId);
      const best = recordMap.get(it.exerciseId);
      if (!ex || !best) continue;
      let wert = 0;
      let satz: SetEntry | null = null;
      for (const set of final.entries[it.id] ?? []) {
        if (!beatsRecord(ex, set, best)) continue;
        const m = setMetric(ex, set);
        if (m > wert) {
          wert = m;
          satz = set;
        }
      }
      if (wert <= 0) continue;
      const sprung = (wert - best.best) / best.best;
      if (sieger && sprung <= siegerSprung) continue;
      const prevSession = log.find((s) => s.date === best.date);
      sieger = {
        figur: figurFor(ex),
        region: regionOf(ex),
        exName: ex.name,
        wert,
        einheit: recordUnit(best.kind),
        kind: best.kind,
        satz: satz ? ex.unit === "Min" ? laufText(satz) : fmtSatz(satz.weight, satz.reps, ex.unit === "Sek") : undefined,
        delta: wert - best.best,
        prevPlattenNr: prevSession ? nummern.get(prevSession) : undefined,
      };
      siegerSprung = sprung;
    }
    setCompleteSieger(sieger);
    commit(final);
    let summary: Awaited<ReturnType<typeof saveActiveSession>>;
    try {
      summary = await saveActiveSession(final);
    } catch {
      // Das Gerät konnte nicht speichern. Die Einheit bleibt offen und liegt
      // weiter im Live-Stand — nichts ist verloren, „Speichern“ geht erneut.
      toast("Speichern hat nicht geklappt: Der Speicher des Geräts ist voll. Deine Einheit bleibt offen.", {
        kind: "error",
        duration: 8000,
      });
      return;
    }
    activeRef.current = null;
    setActive(null);
    if (summary) {
      setComplete(summary);
      void streamDebrief(final, summary);
    } else router.replace("/");
  };

  const doDiscard = () => {
    setExitOpen(false);
    discardActive();
    activeRef.current = null;
    setActive(null);
    router.replace("/");
  };

  /* ── Rendering ── */

  if (complete) {
    return (
      <SessionComplete
        summary={complete}
        name={todaySession?.name}
        figur={completeFigur ?? undefined}
        region={completeRegion}
        sieger={completeSieger ?? undefined}
        onDone={() => router.replace("/")}
      />
    );
  }
  // Redirect läuft bereits bei "none" — dort bleibt es leer (kein Zucken).
  if (boot === "none") return null;
  // Resume liest asynchronen Storage — hier ist die Wartezeit real, das
  // Gerüst pulsiert (Workout-Silhouette: Kopfzeile, Titel, Bühne, CTA).
  if (boot === "loading")
    return (
      <div aria-busy="true" className="mx-auto max-w-md px-5 pt-5">
        <div className="flex items-center justify-between">
          <Skeleton pulse className="h-8 w-24" />
          <Skeleton pulse className="h-8 w-8 rounded-pill" />
        </div>
        <Skeleton pulse className="mt-6 h-7 w-2/3" />
        <Skeleton pulse className="mt-4 h-64 w-full" />
        <Skeleton pulse className="mt-4 h-12 w-full" />
      </div>
    );

  if (boot === "gate") {
    return (
      <>
        <div className="pt-10 text-center">
          <p className="font-mono text-3xs font-bold text-muted">
            Gleich geht&apos;s los
          </p>
          <h1 className="mt-1 font-display font-bold text-2xl text-fg">
            {todaySession?.name ?? "Deine Einheit"}
          </h1>
        </div>
        <ReadinessGate
          open
          onClose={() => begin()}
          onSubmit={(r, spareBack) => {
            setReadiness(r);
            setBackSpareToday(spareBack);
            begin(r, spareBack);
          }}
        />
      </>
    );
  }

  const st = active;
  if (!st) return null;

  if (st.phase === "warmup") {
    const drills = warmupDrills;
    const toExercise = () => patch((s) => ({ ...s, phase: "exercise" }));
    if (!drills.length) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
          <p>Für diese Einheit ist kein passendes Aufwärmgerät ausgewählt.</p>
          <Button onClick={toExercise}>Zur ersten Übung</Button>
        </div>
      );
    }
    return (
      <CountdownMusik.Provider value={duckFor}>
        <WarmupPlayer
          key={drills[0].id}
          drills={drills}
          voiceOn={!!settings.voiceCues}
          onClose={toExercise}
          onFinished={() => {
            success();
            toExercise();
          }}
        />
      </CountdownMusik.Provider>
    );
  }

  // Nur die allerletzte Änderung zurücknehmen. Eine weitere Eingabe, der
  // Gerätewechsel oder der Abschluss entwerten die Aktion automatisch.
  const ruecknahmeAnbieten = (text: string, vorher: ActiveSessionState, nachholen?: () => void,
      label = "Rückgängig") => {
    const nachher = activeRef.current;
    if (!nachher || vorher === nachher) return;
    entferneUndo();
    undoMeldung.current = toast(text, {
      duration: 5000,
      action: { label, onClick: () => {
        if (activeRef.current !== nachher || uhrOffen()) return;
        cancelCoachCall();
        setCoachCall(null);
        commit(vorher);
        nachholen?.();
        if (vorher.session !== nachher.session) setTodaySession(vorher.session);
        if (vorher.rest) scheduleCoachCall(vorher.rest.itemId, vorher.rest.setIdx);
        tap();
      } },
    });
  };

  if (st.phase === "finish") {
    return (
      <CountdownMusik.Provider value={duckFor}>
        <FinishFlow
          state={st}
          allLib={allLib}
          saving={saving}
          onDraft={aenderung => patch(s => ({ ...s, ...aenderung }))}
          onLauf={(lauf, note) => {
            const stand = activeRef.current;
            const band = byId.get(LAUFBAND);
            if (!stand || !band || saving || stand !== st) return;
            const neu = abschlussLauf(stand, band, lauf, activeGym?.id, geschont);
            if (neu === stand) return;
            const vorher = { ...stand, note };
            delete vorher.laufbandEntwurf;
            commit({ ...neu, note });
            setTodaySession(neu.session);
            tap();
            ruecknahmeAnbieten(lauf ? "Lauf übernommen." : "Lauf entfernt.", vorher);
          }}
          onBack={() => patch((s) => ({ ...s, phase: "exercise" }))}
          onSave={(b, n) => void doSave(b, n)}
        />
      </CountdownMusik.Provider>
    );
  }

  const items = st.session.items;
  const item = items[st.currentIndex];
  const baseEx = item ? byId.get(item.exerciseId) : undefined;
  if (!item || !baseEx) return null;
  const ex = itemExercise(baseEx, item);
  const aktuelleStufe = stufeFuerUebung(ex, prescCtx);
  const sets = st.entries[item.id] ?? [];
  // Ohne Historie liefert die Startgewichts-Engine den Anker — presc macht
  // daraus Vorschlag, Platzhalter und Ein-Tap-Eintrag.
  const vorlast = vorermuedung(st, item.id, byId);
  const start = vorlast && !doneSetsFor(st, item.id) && !rest ? vorlast : undefined;
  const leichter = start?.deutlich && !pause && !phase.due && !phase.returning && !scale.cap &&
    scale.loadMult >= 1 ? leichtererStart(st, ex, aktuelleStufe) : undefined;
  const basis = prescForItem(ex, item.trotzSchonung
    ? { ...prescCtx, scale: { ...prescCtx.scale, cap: true } } : prescCtx, curLp);
  const p = vorlast?.deutlich ? { ...basis, r: String(ex.repLow) } : basis;
  const isExam = st.session.variant === "exam";

  // Ein selbst gewählter Satz ändert nur diese Einheit. Die Startdauer ist
  // ein Richtwert für die Planung. Die Restschätzung folgt den offenen Sätzen.
  const zusatzsatz = !uhrAktiv && kannSatzErgaenzen(st, item.id, ex) ? () => {
    const aktuell = activeRef.current;
    if (!aktuell || uhrOffen() || !kannSatzErgaenzen(aktuell, item.id, ex)) return;
    const vorher = aktuell.session;
    const anzahl = vorher.items[aktuell.currentIndex].sets + 1;
    const index = aktuell.entries[item.id].length;
    if (!applyEdit(setItemSets(vorher, item.id, anzahl))) return;
    committedRef.current.delete(`${item.id}:${index}`);
    tap();
    ruecknahmeAnbieten(`Satz ${anzahl} hinzugefügt.`, aktuell);
  } : undefined;

  const gekuerzt = !uhrAktiv && satzWeniger(st, item.id, ex);
  const satzEntfernen = gekuerzt ? () => {
    if (activeRef.current !== st || uhrOffen() || !applyEdit(gekuerzt)) return;
    tap();
    ruecknahmeAnbieten("Letzten offenen Satz entfernt.", st);
  } : undefined;

  // Die Wahl gilt nur für diese Einheit. Eine bereits gestartete Kombination
  // bleibt auch nach dem Neuladen und beim Wechsel des Kalendertags erhalten.
  const paar = aktiverSupersatz(st.session, byId);
  const imPaar = paar?.includes(item.id);
  const partner = imPaar ? partnerIndex(st, item.id, byId) : null;
  const vorbereiten = paar && imPaar && !st.supersatzBereit &&
    paar.every(id => doneSetsFor(st, id) === 0);
  const trennen = () => {
    tap();
    patch(s => ({
      ...vollePause(s, byId),
      session: { ...s.session, supersatz: undefined },
      supersatzBereit: undefined,
    }));
    toast("Du trainierst einzeln weiter. Deine Sätze bleiben erhalten.");
  };
  const angebot = overviewOpen && !paar && !rest && !st.backSafe && supersatzErlaubt && !scale.cap && scale.loadMult >= 1
    ? supersatzVorschlag(st.session, byId, settings.timeBudgetMin, geschont) : undefined;
  const vorschlag = angebot && angebot.every(id => doneSetsFor(st, id) === 0 && !st.zurueckgestellt?.includes(id)) ? {
    name: items.filter(it => angebot.includes(it.id)).map(it => byId.get(it.exerciseId)?.name).join(" + "),
    starten: () => {
      const session = ordneSupersatz({ ...st.session, supersatz: angebot }, byId, true);
      commit({
        ...st,
        session,
        currentIndex: session.items.findIndex(it => it.id === angebot[0]),
        supersatzBereit: false,
      });
    },
  } : undefined;

  // Live-Phasenband für den Kopf: belichtet sich Kader für Kader.
  const headerGruppen = bandOfActive(st.session, st.entries, byId, log);
  const openLeft = items.filter((it) => {
    const e = byId.get(it.exerciseId);
    return e ? !itemDone(e, st.entries[it.id]) : false;
  }).length;
  const ersparnis = supersatzErsparnisSek(st.session, byId,
    id => workSets(st.entries[id] ?? []).filter(s => !isFilled(s)).length);
  const normalMin = estimateRemainingMin(
    items
      .map((it) => {
        const e = byId.get(it.exerciseId);
        return e ? { ex: e, sets: st.entries[it.id] ?? [] } : null;
      })
      .filter((x): x is { ex: Exercise; sets: SetEntry[] } => x !== null),
  );
  const remainMin = Math.max(0, Math.round(normalMin - ersparnis / 60));
  const doneCount = doneWorkSets(st.entries);
  const restSet = rest ? st.entries[rest.itemId]?.[rest.setIdx] : undefined;
  const restItem = rest
    ? items.find((it) => it.id === rest.itemId)
    : undefined;
  const restEx = restItem ? byId.get(restItem.exerciseId) : undefined;

  const bezug = restItem ?? item;
  const reihe = st.entries[bezug.id] ?? [];
  const satzIdx = rest?.setIdx ?? reihe.reduce((k, s, i) => !s.warmup && isFilled(s) ? i : k, -1);
  const rat = feedbackFuer(st, bezug.id, satzIdx);
  const vorher = bezug.id === item.id ? vorlast : vorermuedung(st, bezug.id, byId);
  // Wichtige Korrektur- und Pausenhinweise haben Vorrang. Das konkrete
  // Gewichts- und Wiederholungsziel bleibt direkt über der Erklärung sichtbar.
  const begruendung = rat && !rat.pausePlus && (rat.schritt || !(restEx ?? ex).weighted)
    ? vorher ? `${vorher.name} vorbelastet · ${vorher.text}` : eigenerAbfall(st, bezug.id, byId)
    : undefined;
  const antwort = !begruendung && coachCall?.itemId === bezug.id && coachCall.setIdx === satzIdx ? coachCall : null;
  const ziel = rat?.ziel;
  const uebernehmen = (kg: number, atlas = false) => {
    if (!ziel || activeRef.current !== st || uhrOffen()) return;
    const neu = folgeGewicht(st, bezug.id, ziel.index, kg, atlas);
    if (neu === st) return;
    cancelCoachCall();
    setCoachCall(null);
    commit(neu);
    ruecknahmeAnbieten("Gewicht angepasst.", st);
    tap();
  };
  const weniger = ziel && stufeRunter(ziel.kg, aktuelleStufe);
  const zusatzPause = rest && antwort?.adjustment?.kind === "rest" ? antwort.adjustment.value : 0;
  const aktion = rat?.vorschlag != null
    ? `Auf ${fmtGewicht(rat.vorschlag)} kg`
    : zusatzPause ? `+${zusatzPause} s Pause` : undefined;
  const atlas = (
    <AtlasPanel
      ex={ex}
      item={item}
      sets={sets}
      presc={p}
      record={recordMap.get(ex.id) ?? null}
      readiness={gewichtsSkala}
      weightStep={aktuelleStufe}
      lastPerf={curLp}
      isExam={isExam}
      motivateOn={settings.coachMotivation !== false}
      voiceOn={!!settings.voiceCues}
      satz={rat ? {
        nr: workSetNo(reihe, satzIdx),
        werte: fmtSatz(reihe[satzIdx].weight, reihe[satzIdx].reps, (restEx ?? ex).unit === "Sek"),
        ansagen: !!restSet && (restSet.rir != null || restSet.intensity != null) &&
          (!!rat.schritt || rat.vorschlag != null || restSet.rir === 0 || restSet.intensity === 5),
        schritt: rat.schritt,
        paar: kurzhantelAnzahl(restEx ?? ex) === 2,
        herkunft: bezug.id !== item.id ? restEx?.name : undefined,
        text: begruendung ?? antwort?.say ?? rat.text,
        live: !!antwort,
        aktion,
        gewichtAendern: rat.vorschlag != null,
        uebernehmen: () => {
          if (rat.vorschlag != null) uebernehmen(rat.vorschlag, true);
          else if (zusatzPause && activeRef.current === st) {
            setRest(r => r ? shiftRest(r, zusatzPause) : r);
            setCoachCall(null);
            tap();
          }
        },
      } : undefined}
    />
  );

  const korrekturItem = korrektur && items.find(it => it.id === korrektur.id);
  const korrekturEx = korrekturItem && byId.get(korrekturItem.exerciseId);
  const original = korrektur && st.entries[korrektur.id]?.[korrektur.index];
  const berichtigen = (neu: SetEntry | null) => {
    setKorrektur(null);
    const aktuell = activeRef.current;
    if (!aktuell || !korrektur || !original || !korrekturEx) return;
    const { id, index } = korrektur;
    if (aktuell.entries[id]?.[index] !== original) return;
    const stand = korrigiereSatz(aktuell, id, index, neu);
    if (stand === aktuell) return;
    if (!neu) committedRef.current.delete(`${id}:${index}`);
    const rekord = recordMap.get(korrekturEx.id);
    if (!rekord || !stand.entries[id].some(s => beatsRecord(korrekturEx, s, rekord)))
      recordCelebratedRef.current.delete(id);
    const r = stand.rest;
    commit(neu?.rir === 0 && r?.itemId === id && r.setIdx === index ? vollePause(stand, byId) : stand);
    cancelCoachCall();
    setCoachCall(null);
    if (r) scheduleCoachCall(r.itemId, r.setIdx);
    tap();
    ruecknahmeAnbieten(neu ? "Satz korrigiert." : "Eintrag entfernt. Der Satz ist wieder offen.", aktuell, () => {
      committedRef.current.add(`${id}:${index}`);
      if (rekord && beatsRecord(korrekturEx, original, rekord)) recordCelebratedRef.current.add(id);
    });
  };

  const hinzufuegen = (anzahl: number) => {
    if (!wahl || !auswahl || activeRef.current !== st) return;
    const erweitert = wahl.waehlen(auswahl.ex.id, auswahl.modell);
    if (erweitert === st.session) return;
    const neu = erweitert.items[erweitert.items.length - 1];
    if (!applyEdit(setItemSets(erweitert, neu.id, anzahl))) return;
    setAuswahl(null);
    tap();
    ruecknahmeAnbieten(`${auswahl.ex.name} hinzugefügt.`, st);
  };

  const restMark = "var(--accent)";
  const umfang = restVorschlag(st, byId, {
    log, ort: activeGym, notizen: exerciseNotes, geschont, disabled: disabledExercises,
    schonen: !!pause || phase.returning || phase.due || rueckenHeute,
  });
  const umfangWahl = (reduzieren: boolean) => {
    setUmfangOffen(false);
    if (!umfang || activeRef.current !== st || uhrOffen()) return;
    if (reduzieren && !applyEdit(setItemSets(st.session, umfang.ziel.id, umfang.ziel.sets - 1))) return;
    patch(s => ({ ...s, belastungGeprueft: [...(s.belastungGeprueft ?? []), umfang.key] }));
    if (reduzieren) ruecknahmeAnbieten("Einen Satz weniger eingeplant.", st);
    tap();
  };
  const rueckgaengig = () => {
    if (!rest || !restSet || activeRef.current !== st || uhrOffen()) return;
    const { itemId: id, setIdx: idx } = rest;
    const offen = korrigiereSatz(st, id, idx, null);
    if (offen === st) return;
    // Gewicht als editierbaren Entwurf stehen lassen, keine Wiederholung mitzählen.
    offen.entries[id][idx] = { weight: restSet.weight, reps: "" };
    committedRef.current.delete(`${id}:${idx}`);
    recordCelebratedRef.current.delete(id);
    cancelCoachCall();
    setCoachCall(null);
    commit(offen);
    ruecknahmeAnbieten("Satz zurückgenommen.", st, () => {
      committedRef.current.add(`${id}:${idx}`);
    }, "Wiederherstellen");
  };
  const danach = danachId ? items.find(it => it.id === danachId) : undefined;
  const danachEx = danach ? byId.get(danach.exerciseId) : undefined;
  const nachPauseZiel = danach && danach.id !== bezug.id && restNext?.kind === "satz" &&
    vorermuedung(st, danach.id, byId)?.deutlich
    ? { ...restNext, reps: String(danach.repLow) } : restNext;
  const verschiebung = besetztId
    ? (rest ? besetztInPause : besetzt)(st, besetztId, byId, equip, geschont) : null;
  const tauschbar = !isExam && !uhrAktiv && !!tauschId;
  const vorziehen = () => {
    // Ein inzwischen eingetragener Satz (z.B. nach Blur) hat Vorrang.
    if (!verschiebung || activeRef.current !== st || uhrOffen()) return;
    tap();
    cancelCoachCall();
    setCoachCall(null);
    setBesetztId(null);
    commit(verschiebung.stand);
    window.scrollTo(0, 0);
    ruecknahmeAnbieten(`Danach zurück zu ${verschiebung.spaeter.name}.`, st);
  };

  return (
    <CountdownMusik.Provider value={duckFor}>
    <WatchEmpfang>
    <DockSlotContext.Provider value={rest ? null : slotEl}>
    {/* Der Inhalt bekommt so viel Auslauf, wie das Dock GEMESSEN hoch ist —
        ein fester Abstand lag daneben, sobald das Dock wuchs (Bewertung,
        „Als Nächstes“), und verdeckte dann die Satzliste. */}
    <TrainingsRahmen>
      <div ref={sentinelRef} aria-hidden className="-mb-3 h-px" />
      {/* Der Kopf haftet beim Scrollen: Full-bleed über -mx-5 (AppShell wrappt
          in px-5), z-20 unter dem Dock (30) und Sheets (50). */}
      <div
        className={cn(
          "sticky top-0 z-20 -mx-5 bg-surface-0 px-5 pb-1",
          condensed && "border-b border-line",
        )}
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.25rem)" }}
      >
        <ProgressHeader
          gruppen={headerGruppen}
          currentIndex={st.currentIndex}
          remainMin={remainMin}
          onExit={() => setExitOpen(true)}
          onPuls={() => setPulsOffen(true)}
          puls={puls}
          onAdd={!isExam && !uhrAktiv ? () => setErgaenzen(true) : undefined}
          onOverview={() => { if (!uhrOffen()) setOverviewOpen(true); }}
        />
      </div>

      <SpotifyNowPlaying />
      {umfang && !uhrAktiv && (
        <Button type="button" variant="secondary" full aria-haspopup="dialog"
          className="text-sm" onClick={() => setUmfangOffen(true)}>
          ATLAS · {umfang.muskel} anpassen?
        </Button>
      )}

      {vorbereiten && paar ? (
        <SupersatzStart
          uebungen={items.filter(it => paar.includes(it.id)).map(it => ({
            ex: byId.get(it.exerciseId)!,
            sets: st.entries[it.id] ?? [],
            onBesetzt: !rest && station(byId.get(it.exerciseId)!, equip, it.modell) ? () => setBesetztId(it.id) : undefined,
          }))}
          onBereit={() => patch(s => ({
            ...s,
            currentIndex: items.findIndex(it => it.id === paar[0]),
            supersatzBereit: true,
          }))}
          onTrennen={trennen}
        />
      ) : (
      <>
      {imPaar && paar && (
        <SupersatzStatus
          seite={paar[0] === item.id ? "A" : "B"}
          partner={partner == null ? null : byId.get(items[partner].exerciseId)?.name ?? null}
          onTrennen={trennen}
        />
      )}
      {st.zurueckgestellt?.includes(item.id) && !itemDone(ex, sets) && (
        <p role="status" className="rounded-inner bg-surface-2 px-3 py-2 text-sm font-bold text-fg">
          Zurück am Gerät · {doneSetsFor(st, item.id) ? "Offene Sätze fortsetzen" : "Ist die Station jetzt frei?"}
        </p>
      )}
      <ExerciseStage
        pausiert={!!rest || pulsOffen || overviewOpen || editOpen || exitOpen || !!anleitung || swapOpen || !!besetztId || !!korrektur || ergaenzen || !!auswahl || umfangOffen}
        einheitId={st.startedAt}
        key={`${item.id}:${item.exerciseId}:${item.modell ?? ""}`}
        ex={ex}
        item={item}
        sets={sets}
        presc={p}
        lastPerf={curLp}
        relatedPerf={curRel}
        nextExName={nextExName}
        record={recordMap.get(ex.id) ?? null}
        isExam={isExam}
        aidNote={exerciseNotes[ex.id]}
        weightStep={aktuelleStufe}
        zoetropOn={settings.zoetrope !== false}
        onOpenGuide={modelle => setAnleitung({ itemId: item.id, exId: ex.id, modelle })}
        onUhrAktiv={setUhrAktiv}
        uhrAktiv={uhrAktiv}
        onBesetzt={!isExam && !rest && !uhrAktiv ? () => setBesetztId(item.id) : undefined}
        onSwap={tauschbar ? () => setSwapOpen(true) : undefined}
        onPrev={goPrev}
        onNext={goNext}
        onZusatzsatz={!rest ? zusatzsatz : undefined}
        onSatzEntfernen={!rest ? satzEntfernen : undefined}
        onKorrektur={index => { if (!uhrOffen()) setKorrektur({ id: item.id, index }); }}
        vorbelastung={start ? (
          <Vorbelastung hinweis={start}
            wdh={start.deutlich && ex.unit === "Wdh" ? ex.repLow : undefined}
            proHantel={kurzhantelAnzahl(ex) === 2}
            leichter={leichter && {
              kg: leichter.kg,
              uebernehmen: () => {
                if (activeRef.current !== st || uhrOffen()) return;
                commit(leichter.stand);
                ruecknahmeAnbieten("Startgewicht gesenkt.", st);
                tap();
              },
            }}
          />
        ) : undefined}
        feedback={!rest && rat ? atlas : undefined}
        folgeziel={ziel}
        onWeight={(i, val) => setFieldEffort(item.id, i, "weight", val)}
        onReps={(i, oldVal, val) => onReps(item.id, i, oldVal, val)}
        onRir={(i, val) => setFieldEffort(item.id, i, "rir", val)}
        onIntensity={(i, val) => setFieldEffort(item.id, i, "intensity", val)}
        onCardioMinutes={(minuten) => setField(item.id, 0, "reps", minuten)}
      />

      {!rest && !rat && !start && atlas}

      {/* Was danach kommt — gestrichelt, nur Info; „Weiter“ springt dorthin. */}
      {nextExName && !imPaar && (
        <p className="flex min-h-11 items-center gap-2 rounded-inner border-dick border-dashed border-rand px-3.5 py-2 text-sm text-muted">
          <span className="shrink-0">Danach</span>
          <span className="min-w-0 truncate font-display text-base font-extrabold text-fg">
            {nextExName}
          </span>
        </p>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button
          variant="secondary"
          onClick={goPrev}
          disabled={st.currentIndex === 0}
          aria-label="Vorherige Übung"
          className="shrink-0 px-4"
        >
          <ChevronLeft size={20} aria-hidden />
        </Button>
        <Button variant="secondary" onClick={goNext} className="flex-1">
          {openLeft === 0 ? (
            <>
              <Flag size={18} aria-hidden /> Zum Abschluss
            </>
          ) : (
            <>
              Weiter <ChevronRight size={18} strokeWidth={2.5} aria-hidden />
            </>
          )}
        </Button>
      </div>
      </>
      )}

      {/* Das Dock: EIN Wirt unten — Pause ODER „Satz eintragen“ (kommt
          per Portal aus der Satzkarte). Beim Tippen in ein Feld unsichtbar:
          die iOS-Tastatur schiebt feste Elemente sonst mitten ins Bild. */}
      <div ref={dockRef} className="satzleiste fixed inset-x-0 bottom-0 z-30">
        {rest && (
          <RestCues
            key={`${rest.itemId}:${rest.setIdx}`}
            endsAt={rest.endsAt}
            voice={!!settings.voiceCues}
          />
        )}
        {rest ? (
          <RestPanel
            onTimer={() => setTimerOffen(true)}
            endsAt={rest.endsAt}
            total={rest.total}
            anpassung={rest.anpassung}
            atlas={rat ? atlas : null}
            onUndo={rueckgaengig}
            onMehrPause={rat?.pausePlus && restEx && !rest.anpassung && !rest.manuell &&
              rest.total === restSecFor(restEx)
              ? () => { if (activeRef.current === st) setRest(shiftRest(rest, 30)); } : undefined}
            onKorrektur={() => setKorrektur({ id: rest.itemId, index: rest.setIdx })}
            gewicht={ziel ? {
              weniger: weniger && weniger < ziel.kg ? () => uebernehmen(weniger) : undefined,
              mehr: () => uebernehmen(stufeHoch(ziel.kg, aktuelleStufe)),
              paar: kurzhantelAnzahl(ex) === 2,
              vorschlagOffen: rat?.vorschlag != null,
            } : undefined}
            set={restSet}
            timed={restEx?.unit === "Sek"}
            setNo={restSet ? workSetNo(st.entries[rest.itemId] ?? [], rest.setIdx) : 0}
            next={ziel && restNext?.kind === "satz" && restNext.gleich
              ? { ...restNext, weight: String(ziel.kg), reps: String(ziel.wdh) } : nachPauseZiel}
            onBesetzt={danachId && danachEx && !uhrAktiv && station(danachEx, equip, danach?.modell)
              ? () => setBesetztId(danachId) : undefined}
            markVar={restMark}
            onRir={(v) => rest && setFieldEffort(rest.itemId, rest.setIdx, "rir", v)}
            onIntensity={(v) =>
              rest && setFieldEffort(rest.itemId, rest.setIdx, "intensity", v)
            }
            onAdd={() => setRest((r) => (r ? shiftRest(r, 15) : r))}
            onZusatzsatz={zusatzsatz}
            onSatzEntfernen={satzEntfernen}
            onSub={() => setRest((r) => (r ? shiftRest(r, -15) : r))}
            onSkip={() => patch(s => nachPause(pauseBestaetigt(s), byId))}
          />
        ) : (
          <div
            ref={setSlotEl}
            className="border-t border-line bg-surface-0 px-5 pt-3 empty:hidden"
            style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
          />
        )}
      </div>

      <PulsPanel open={pulsOffen} onClose={() => setPulsOffen(false)}
        schonen={scale.cap}
        onPuls={setPuls}
        pauseId={rest ? `${rest.itemId}:${rest.setIdx}:${rest.beginn ?? ""}` : undefined}
        endsAt={rest?.endsAt}
        onVerlaengern={() => setRest(r => r && r === rest ? shiftRest(r, 30) : r)} />
      {timerOffen && rest && (
        <Sheet open title="Pausentimer" onClose={() => setTimerOffen(false)}>
          <div className="space-y-3 pb-2">
            <Systemtimer endsAt={rest.endsAt} />
            <Button full variant="secondary" onClick={() => {
              setTimerOffen(false);
              setPulsOffen(true);
            }}>Puls und Erholung prüfen</Button>
          </div>
        </Sheet>
      )}
      {umfang && umfangOffen && (
        <Sheet open title="Restliches Training" onClose={() => setUmfangOffen(false)}>
          <div className="space-y-3">
            <p className="font-display text-lg font-extrabold text-accent-ink">ATLAS · {umfang.muskel}</p>
            <p className="text-base text-fg">
              {umfang.begruendung || `Mit deiner Ergänzung sind ${umfang.n} direkte Sätze geplant, ${umfang.fertig} davon erledigt.${umfang.hart ? " Du warst bereits am Limit." : ""}`}
            </p>
            <p className="text-sm text-muted">
              Wenn du Kräfte sparen möchtest, kannst du bei „{umfang.name}“ von {umfang.ziel.sets} auf {umfang.ziel.sets - 1} reduzieren.
              {!umfang.begruendung && " Deine Ergänzung bleibt im Plan."}
            </p>
            <Button full onClick={() => umfangWahl(false)}>So lassen</Button>
            <Button full variant="secondary" onClick={() => umfangWahl(true)}>Einen Satz weniger</Button>
          </div>
        </Sheet>
      )}
      {korrektur && korrekturEx && original && (
        <SatzKorrektur
          satz={original}
          titel={original.warmup ? "Aufwärmsatz korrigieren" :
            `Satz ${workSetNo(st.entries[korrektur.id], korrektur.index)} korrigieren`}
          gewicht={!!korrekturEx.weighted}
          zeit={korrekturEx.unit === "Sek"}
          stufe={stufeFuerUebung(korrekturEx, prescCtx)}
          hantelpaar={kurzhantelAnzahl(korrekturEx) === 2}
          onClose={() => setKorrektur(null)}
          onSave={berichtigen}
        />
      )}
      {ergaenzen && wahl && (
        <ExercisePicker open currentId="" pool={wahl.pool} katalog={wahl.katalog} onClose={() => setErgaenzen(false)}
          onPick={(id, modell) => {
            setErgaenzen(false);
            const ex = byId.get(id);
            if (ex && wahl.waehlen(id, modell) !== st.session) setAuswahl({ ex, modell });
          }}
        />
      )}
      {auswahl && (
        <ErgaenzungSheet stand={st} ex={auswahl.ex} modell={auswahl.modell}
          onClose={() => setAuswahl(null)} onAdd={hinzufuegen} />
      )}

      <BesetztSheet
        open={besetztId != null}
        vorschlag={verschiebung}
        onClose={() => setBesetztId(null)}
        onWeiter={vorziehen}
        onSwap={tauschbar && !rest && !vorbereiten && besetztId === item.id ? () => {
          setBesetztId(null);
          setSwapOpen(true);
        } : undefined}
      />

      <OverviewSheet
        open={overviewOpen}
        onClose={() => setOverviewOpen(false)}
        session={st.session}
        allLib={allLib}
        entries={st.entries}
        zurueckgestellt={st.zurueckgestellt}
        currentIndex={st.currentIndex}
        onJump={(i) => patch((s) => ({ ...s, currentIndex: i }))}
        onEdit={() => setEditOpen(true)}
        vorschlag={vorschlag}
      />

      <SessionEditSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        session={st.session}
        allLib={allLib}
        has={has}
        backSafe={st.backSafe}
        doneSetsFor={(id) => doneSetsFor(st, id)}
        onChange={applyEdit}
      />

      {/* Schnell-Tausch aus der Bühne — gleicher Picker wie im Edit-Sheet. */}
      {swapOpen && wahl && <ExercisePicker
        open
        onClose={() => setSwapOpen(false)}
        pool={wahl.pool}
        katalog={wahl.katalog}
        currentModell={item.modell}
        currentId={item.exerciseId}
        onPick={quickSwap}
      />}

      <GuideSheet
        open={anleitung?.itemId === item.id && anleitung.exId === ex.id}
        onClose={() => setAnleitung(null)}
        ex={ex}
        modelle={anleitung?.modelle}
      />

      <Sheet open={exitOpen} onClose={() => setExitOpen(false)} title="Training beenden?">
        {doneCount > 0 ? (
          <>
            <p className="mb-4 text-sm text-muted">
              Du hast {doneCount} {doneCount === 1 ? "Satz" : "Sätze"} erledigt.
              Beenden speichert diese — der Rest wird verworfen.
            </p>
            <div className="flex flex-col gap-2">
              <Button
                variant="strong"
                full
                onClick={() => {
                  setExitOpen(false);
                  patch((s) => ({ ...s, phase: "finish" }));
                }}
              >
                Zum Abschluss
              </Button>
              <Button variant="secondary" full onClick={() => setExitOpen(false)}>
                Weiter trainieren
              </Button>
              <Button variant="danger" full onClick={doDiscard}>
                Ohne Speichern verwerfen
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted">
              Noch kein Satz erledigt. Training wirklich verlassen? Es wird
              nichts gespeichert.
            </p>
            <div className="flex flex-col gap-2">
              <Button variant="strong" full onClick={doDiscard}>
                Training verlassen
              </Button>
              <Button variant="secondary" full onClick={() => setExitOpen(false)}>
                Weiter trainieren
              </Button>
            </div>
          </>
        )}
      </Sheet>
    </TrainingsRahmen>
    </DockSlotContext.Provider>
    </WatchEmpfang>
    </CountdownMusik.Provider>
  );
}

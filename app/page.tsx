"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarDays, CheckCircle2, ChevronDown, ChevronRight, Gauge, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { OffeneEinheit } from "@/components/home/OffeneEinheit";
import { OrtFrage } from "@/components/home/OrtFrage";
import { SessionCard } from "@/components/home/SessionCard";
import { StartDock } from "@/components/home/StartDock";
import { MuskelErholung } from "@/components/home/MuskelErholung";
import { PlateauHinweis } from "@/components/home/PlateauHinweis";
import { MorgenFrage } from "@/components/home/MorgenFrage";
import { SupersatzWahl } from "@/components/home/SupersatzWahl";
import { schoneMuskeln } from "@/lib/tagesplan";
import { supersatzErsparnisSek } from "@/lib/supersaetze";
import { WOCHENZIEL } from "@/lib/training-science";
import { WochenLeiste } from "@/components/home/WochenLeiste";
import { useNavSlot } from "@/components/layout/NavSlot";
import { CoachCard } from "@/components/coach/CoachCard";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Pressable } from "@/components/ui/pressable";
import { Segment } from "@/components/ui/Segment";
import { useTraining } from "@/components/providers/TrainingProvider";
import { athletePersona, effectiveProfile } from "@/lib/athlete";
import { homeChips } from "@/lib/coaching";
import { tap } from "@/lib/haptics";
import { primeAudio } from "@/lib/beep";
import { tagesformText } from "@/lib/readiness";
import {
  ladeTrainingsstand,
  planZumStart,
  type ActiveSessionState,
} from "@/lib/active-session";
import { geraeteLabels, hasFuer, ortSignatur } from "@/lib/orte";
import { reqOk } from "@/lib/progression";
import { modellPlan } from "@/lib/lf-uebernahme";
import { eindeutigerPlan } from "@/lib/varianten";
import { generateFallbackSession } from "@/lib/session-fallback";
import {
  passeZeitAn,
  resolveDailySession,
  schoneRuecken,
  todayKey,
  type DailySession,
  type SessionVariant,
} from "@/lib/session-model";
import { estimateSessionMin } from "@/lib/session-time";
import { fmtPlatteDatum, plattenNummer } from "@/lib/platte";
import { SPRING } from "@/lib/motion";
import { toast } from "@/lib/toast";
import { requestAtlasSession, type AtlasFehler } from "@/lib/today-session";
import { cn } from "@/lib/utils";

const ReadinessGate = dynamic(() => import("@/components/workout/ReadinessGate").then(m => m.ReadinessGate));
const SessionEditSheet = dynamic(() => import("@/components/home/SessionEditSheet").then(m => m.SessionEditSheet));
const StreakCalendar = dynamic(() => import("@/components/progress/StreakCalendar").then(m => m.StreakCalendar));

export default function HomePage() {
  const router = useRouter();
  const [startet, zumTraining] = useTransition();
  const reduce = useReducedMotion();
  const {
    todaySession,
    setTodaySession,
    log,
    equip,
    body,
    cardio,
    exerciseNotes,
    daysAgo,
    weekCount,
    weekTarget,
    erholung,
    geschont,
    heuteDeaktiviert,
    setErholungsWahl,
    plateaus,
    settings,
    setBudget,
    coach,
    todayReadiness,
    setReadiness,
    readinessScale,
    allLib,
    acceptDeload,
    acceptExam,
    dismissCard,
    lastBackRed,
    rueckenHeute,
    backSpareToday,
    setBackSpareToday,
    backSafeActive,
    disabledExercises,
    gyms,
    activeGym,
    nurStudio,
    waehleOrt,
    saveActiveSession,
    discardActive,
    phase,
    deloadActive,
  } = useTraining();

  const has = useMemo(
    () => (activeGym ? hasFuer(activeGym) : (k: string) => (equip as string[]).includes(k)),
    [activeGym, equip],
  );
  const navSlot = useNavSlot();
  const vorschau = useRef<() => void>(null);
  const chips = homeChips({ daysAgo, weekCount, weekTarget });
  const now = new Date();
  // Kopf: laufende Einheiten-Nummer (abgeleitet, nie persistiert), Datum,
  // Zykluswoche aus der Periodisierung.
  const plattenNr = plattenNummer(log);
  const plattenDatum = fmtPlatteDatum(now);
  const [checkIn, setCheckIn] = useState(false);
  const [wochenOffen, zeigeWochen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [composing, setComposing] = useState(false);
  /** Warum die letzte KI-Anfrage nichts lieferte — die Karte sagt es. */
  const [atlasFehler, setAtlasFehler] = useState<AtlasFehler | null>(null);

  // Läuft gerade eine Einheit? Der Live-State lebt gerätelokal (KEYS.active) —
  // hier nur lesen, der Runner verwaltet ihn.
  const [running, setRunning] = useState<ActiveSessionState | null>(null);
  /** Erst nach dieser Prüfung darf ein Ortswechsel neu komponieren. */
  const [aktivGeprueft, setAktivGeprueft] = useState(false);
  /** Sätze aus einer älteren Einheit oder einem inzwischen deaktivierten Ort. */
  const [liegt, setLiegt] = useState<ActiveSessionState | null>(null);
  const [liegtBusy, setLiegtBusy] = useState(false);
  const studio = nurStudio ? activeGym : null;
  useEffect(() => {
    let alive = true;
    void ladeTrainingsstand(studio, disabledExercises).then(({ laufend, offen }) => {
      if (!alive) return;
      setRunning(laufend);
      setLiegt(offen);
      setAktivGeprueft(true);
    });
    return () => {
      alive = false;
    };
  }, [studio, disabledExercises]);
  const speichereLiegt = async () => {
    if (!liegt) return;
    setLiegtBusy(true);
    try {
      const gespeichert = await saveActiveSession(liegt);
      toast(gespeichert ? "Einheit gespeichert." : "In der Einheit stand kein Satz.", {
        kind: gespeichert ? "success" : "info",
      });
      setLiegt(null);
    } catch {
      toast("Speichern hat nicht geklappt: Der Speicher des Geräts ist voll.", { kind: "error" });
    } finally {
      setLiegtBusy(false);
    }
  };
  const verwerfeLiegt = () => {
    discardActive();
    setLiegt(null);
  };

  // Laufende Referenzen für die asynchrone KI-Antwort: nur eine unveränderte
  // Fallback-Session desselben Kompositions-Laufs darf ersetzt werden.
  const genRef = useRef(0);
  const sessionRef = useRef<DailySession | null>(null);
  sessionRef.current = todaySession;
  /** Verzögerte KI-Anfrage (Zeitregler) — wird bei jedem compose neu gesetzt. */
  const atlasTimer = useRef(0);
  /** Die EINE laufende KI-Anfrage; jede neue bricht sie ab. */
  const atlasAbort = useRef<AbortController | null>(null);
  const runningRef = useRef(false);
  runningRef.current = !!running || startet;

  const sessionLocked = !!running || !!todaySession?.completedAt;

  // Trainingsort: die Signatur dieses Renders (Ort-Id + Geräte + im Katalog
  // ausgeblendete Übungen). compose()
  // stempelt sie auf die Einheit — weicht sie später ab, passt die Einheit
  // nicht mehr zum Ort.
  const mehrereOrte = !nurStudio && gyms.length >= 2;
  const profil = useMemo(() => effectiveProfile(settings, body), [settings, body]);
  // Für die Signatur werden Geräte und ausgeblendete Übungen sortiert.
  // Beim Öffnen der Vorschau oder Tippen auf Start bleibt der Ort gleich.
  const ortJetzt = useMemo(() => activeGym
    ? { id: activeGym.id, name: activeGym.name, sig: ortSignatur(activeGym, disabledExercises) }
    : undefined, [activeGym, disabledExercises]);

  /** Frisch komponieren: Fallback sofort, ATLAS ersetzt still, wenn möglich.
   *
   *  `budget` MUSS mitgegeben werden, wenn die Zeit gerade umgestellt wurde:
   *  `compose` läuft dann aus der Closure DIESES Renders und sähe in
   *  `settings.timeBudgetMin` noch den alten Wert — die Einheit wäre für die
   *  vorherige Zeit zusammengestellt. Dieselbe Falle gilt für `backSafe`
   *  (Rücken-Schalter, siehe toggleSpare). */
  const compose = (
    opts: {
      wish?: string;
      variant?: SessionVariant;
      budget?: number;
      /** Rückenschonung für DIESE Komposition — der Schalter setzt sie im
       *  selben Klick, die Closure kennt noch den alten Stand. */
      backSafe?: boolean;
      /** Verzögerung NUR für die KI-Anfrage. Der Fallback steht immer sofort —
       *  wer am Zeitregler tippt, soll die neue Einheit augenblicklich sehen
       *  und nicht auf eine Opus-Runde warten, die der nächste Klick ohnehin
       *  verwirft. */
      atlasDelayMs?: number;
    } = {},
  ) => {
    const gen = ++genRef.current;
    const variant = opts.variant === "reset" && activeGym?.nurLifeFitness ? "normal" : opts.variant ?? "normal";
    const budgetMin = opts.budget ?? settings.timeBudgetMin;
    const backSafe = opts.backSafe ?? backSafeActive;
    const ort = ortJetzt;
    const fallback = generateFallbackSession({
      allLib,
      has,
      log,
      budgetMin,
      backSafe,
      injuries: profil.injuries,
      fokusMuskeln: profil.fokusMuskeln,
      equip,
      ort: activeGym?.name,
      ortId: activeGym?.id,
      wish: opts.wish,
      variant,
      disabled: disabledExercises,
      geschont,
      plateaus,
      ruhig: phase.returning || phase.due || deloadActive,
    });
    setTodaySession({
      ...fallback,
      ...(ort ? { ort } : {}),
      ...(opts.wish ? { wish: opts.wish } : {}),
    });
    setComposing(true);

    // KI abgeschaltet → beim Fallback bleiben (bewusste Nutzer-Entscheidung).
    if (settings.aiPlanning === false) {
      setComposing(false);
      return;
    }
    const readinessLine = todayReadiness
      ? `Tagesform (Check-in): Schlaf ${todayReadiness.sleep}/3, Energie ${todayReadiness.energy}/3, Rücken ${todayReadiness.back}/3.`
      : "";
    const frageAtlas = () => {
      if (genRef.current !== gen) return;
      // Genau EINE Anfrage unterwegs: die vorige wird abgebrochen. Vorher
      // löschte compose() nur den noch nicht gefeuerten Timer — ein bereits
      // laufender fetch hatte gar keinen Handle, also liefen bei jedem
      // weiteren Klick zusätzliche Opus-Runden parallel. Sie haben sich
      // gegenseitig ins Timeout gedrängt und nebenbei das Rate-Limit
      // (10/Minute) aufgebraucht — genau das „erst gut, dann gar nicht“.
      atlasAbort.current?.abort();
      const ctrl = new AbortController();
      atlasAbort.current = ctrl;
      requestAtlasSession(
        {
          allLib,
          has,
          log,
          body,
          cardio,
          exerciseNotes,
          budgetMin,
          wish: opts.wish,
          variant,
          backSafe,
          injuries: profil.injuries,
          fokusMuskeln: profil.fokusMuskeln,
          equip,
          ortId: activeGym?.id,
          persona: athletePersona(profil, settings.userName),
          readinessLine,
          disabled: disabledExercises,
          geschont,
          plateaus,
          phase,
          deloadActive,
          ort: activeGym
            ? {
                name: activeGym.name,
                geraete: activeGym.studioHanteln
                  ? ["Kurzhanteln", "Langhantel", "Hantelbank", ...geraeteLabels(activeGym.equip)]
                  : geraeteLabels(activeGym.equip),
                nurGeraete: !!activeGym.nurGeraete && !activeGym.studioHanteln,
              }
            : undefined,
        },
        { signal: ctrl.signal },
      )
        .then((r) => {
          if (genRef.current !== gen) return;
          setComposing(false);
          if ("fehler" in r) {
            // „abgebrochen“ heißt: der Nutzer hat weitergeklickt — kein Fehler.
            setAtlasFehler(r.fehler === "abgebrochen" ? null : r.fehler);
            return;
          }
          setAtlasFehler(null);
          const cur = sessionRef.current;
          // Nur die eigene, unveränderte Fallback-Fassung ersetzen — nie eine
          // editierte oder bereits gestartete Einheit, und nie eine für einen
          // inzwischen gewechselten Ort.
          if (runningRef.current) return;
          if (
            cur &&
            cur.date === r.session.date &&
            cur.source === "fallback" &&
            !cur.edited &&
            cur.ort?.sig === ort?.sig
          ) {
            // Das Zeitfenster gilt auch für ATLAS: der Plan wird, wenn nötig,
            // gekürzt (Sätze, dann Übungen) — nie aufgefüllt, sein Umfang ist
            // gewollt. Rückenschonung bleibt harte Grenze.
            let plan = r.session;
            if (variant === "normal") {
              if (backSafe) plan = schoneRuecken(plan, allLib, has, heuteDeaktiviert).session;
              plan = passeZeitAn(plan, allLib, has, budgetMin, {
                protectCore: backSafe,
                nurKuerzen: true,
              });
            }
            setTodaySession(ort ? { ...plan, ort } : plan);
          }
        })
        .catch(() => {
          // Sicherheitsnetz: requestAtlasSession wirft nicht mehr, aber ein
          // Ladezustand darf unter keinen Umständen hängen bleiben.
          if (genRef.current === gen) setComposing(false);
        });
    };
    window.clearTimeout(atlasTimer.current);
    if (opts.atlasDelayMs) atlasTimer.current = window.setTimeout(frageAtlas, opts.atlasDelayMs);
    else frageAtlas();
  };

  // Beim ersten Öffnen des Tages (oder nach Mitternacht) frisch komponieren —
  // bei mehreren Orten erst, wenn der Ort für heute gewählt ist. Die Wahl
  // setzt `activeGymId` UND `ortTag` im selben Render; der Effekt läuft dann
  // mit frischer Closure (Geräte des gewählten Orts).
  const needsCompose = !todaySession || todaySession.date !== todayKey();
  const [ortTag, setOrtTag] = useState<string | null>(null);
  const frageOffen = mehrereOrte && needsCompose && ortTag !== todayKey();
  useEffect(() => {
    if (needsCompose && !frageOffen) compose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsCompose, frageOffen]);
  const waehleHeute = (id: string) => {
    tap();
    waehleOrt(id);
    setOrtTag(todayKey());
  };

  // Passt die Einheit nicht mehr zum Ort (Umschalter, Geräte geändert, Sync)?
  // Unberührt → neu zusammenstellen; ein Pfad für alle Auslöser. Bearbeitet →
  // nur Hinweis, die Eingriffe gehören dem Nutzer. Läuft/erledigt → nichts.
  const veraltet =
    !needsCompose &&
    !!todaySession?.ort &&
    !!ortJetzt &&
    todaySession.ort.sig !== ortJetzt.sig;
  const fokusVorher = Array.isArray(todaySession?.fokusMuskeln) ? todaySession.fokusMuskeln : [];
  const profilGeaendert = (profil.fokusMuskeln ?? []).join() !== fokusVorher.join();
  const vorherGeschont = Array.isArray(todaySession?.geschont) ? todaySession.geschont : [];
  const lageGeaendert = vorherGeschont.join() !== geschont.join() ||
    (todaySession?.wochenziel ?? WOCHENZIEL) !== weekTarget;
  const bereinigt = useMemo(() => {
    if (!todaySession || sessionLocked) return todaySession;
    return activeGym?.nurLifeFitness
      ? modellPlan(todaySession, activeGym, disabledExercises)
      : eindeutigerPlan(todaySession);
  }, [todaySession, sessionLocked, activeGym, disabledExercises]);
  // Ein bearbeiteter Plan von Zuhause darf den Wechsel zu den Maschinen
  // nicht blockieren. Passende eigene Zusammenstellungen im Studio behalten.
  const fremderPlan = !!studio && !!todaySession && (
    (!!todaySession.ort && todaySession.ort.id !== studio.id) ||
    (todaySession.items.length > 0 && !bereinigt?.items.length)
  );
  const neuPlanen = aktivGeprueft && !needsCompose && !sessionLocked &&
    (fremderPlan || (!todaySession?.edited && (veraltet || profilGeaendert || lageGeaendert || bereinigt !== todaySession)));
  useEffect(() => {
    if (neuPlanen) compose(fremderPlan ? {} : { wish: todaySession?.wish, variant: todaySession?.variant });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [neuPlanen, ortJetzt?.sig]);
  const fehlendHier = useMemo(() => {
    if (!veraltet || !todaySession) return 0;
    const byId = new Map(allLib.map((e) => [e.id, e]));
    return todaySession.items.filter((it) => {
      const ex = byId.get(it.exerciseId);
      return !!ex && !reqOk(ex, has);
    }).length;
  }, [veraltet, todaySession, allLib, has]);

  // Eine selbst bearbeitete Liste nur für heute filtern. Die Übung kehrt
  // bei Freigabe zurück, solange der Nutzer die Liste nicht ändert.
  const erholterPlan = useMemo(() => {
    if (!bereinigt || sessionLocked) return bereinigt;
    const basis = schoneMuskeln(bereinigt, allLib, geschont);
    if (!backSafeActive || basis.variant === "reset") return basis;
    return schoneRuecken(basis, allLib, has, heuteDeaktiviert).session;
  }, [bereinigt, allLib, geschont, sessionLocked, backSafeActive, has, heuteDeaktiviert]);

  // Der Check-in kann den Plan noch ändern. Eine laufende Einheit hat
  // ihre Tagesform und alle manuellen Änderungen schon übernommen.
  const plan = useMemo(() => {
    if (running) return running.session;
    if (!erholterPlan) return null;
    return planZumStart(erholterPlan, allLib, has, readinessScale, settings.timeBudgetMin, backSafeActive, !phase.due && !phase.returning);
  }, [running, erholterPlan, allLib, has, readinessScale, settings.timeBudgetMin, backSafeActive, phase.due, phase.returning]);
  const saetzeGesamt = plan?.items.reduce((n, it) => n + it.sets, 0) ?? 0;
  const resolved = useMemo(
    () => (plan ? resolveDailySession(plan, allLib, has) : []),
    [plan, allLib, has],
  );
  const estimatedMin = useMemo(() =>
    Math.max(0, estimateSessionMin(resolved) - Math.round(plan ? supersatzErsparnisSek(plan, allLib) / 60 : 0)),
    [resolved, plan, allLib]);

  const startbereit = aktivGeprueft && !frageOffen && !liegt && !fremderPlan &&
    !!todaySession && !!plan?.items.length && !todaySession.completedAt;
  const vorladen = startbereit || !!running;
  useEffect(() => {
    if (!vorladen || navigator.onLine === false) return;
    const netz = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (netz?.saveData) return;
    // Nur die Route laden. Der Check-in und die laufende Einheit entstehen
    // erst beim Tippen. Safari ohne Idle-Callback bekommt kurz Zeit zum Zeichnen.
    const lade = () => {
      if (!document.hidden && navigator.onLine !== false) router.prefetch("/workout");
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(lade, { timeout: 1000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(lade, 200);
    return () => window.clearTimeout(id);
  }, [router, vorladen]);

  const start = () => {
    if (startet) return;
    primeAudio();
    // Ab jetzt keine späte KI-Antwort mehr übernehmen — der Runner friert
    // seine eigene Fassung ein.
    runningRef.current = true;
    window.clearTimeout(atlasTimer.current);
    atlasAbort.current?.abort();
    zumTraining(() => router.push("/workout"));
  };

  const waehleZeit = (min: number) => {
    if (min === settings.timeBudgetMin) return;
    setBudget(min);
    // Läuft die Einheit schon oder ist sie abgeschlossen, ändert die Zeit
    // nichts mehr — das ist selbsterklärend.
    if (sessionLocked || !todaySession) return;
    if (todaySession.edited) {
      // Bearbeitete Einheit: Umfang anpassen statt neu komponieren.
      setTodaySession(
        passeZeitAn(bereinigt ?? todaySession, allLib, has, min, {
          protectCore: backSafeActive,
        }),
      );
      return;
    }
    // Entprellt: wer sich durch die Stufen tippt, löst sonst je Klick eine
    // volle Opus-Runde aus — die Antworten überholen sich und es wirkt, als
    // hinge die App. Der Fallback steht trotzdem sofort, weil compose() ihn
    // synchron setzt.
    compose({ wish: todaySession.wish, budget: min, atlasDelayMs: 1200 });
  };

  // „Rücken heute schonen”: Umschalten komponiert neu (solange nicht gestartet).
  // Der neue Status geht EXPLIZIT mit: vorher lief compose() per setTimeout
  // aus derselben Render-Closure und plante mit dem ALTEN backSafeActive —
  // der Schalter wirkte erst bei der übernächsten Komposition.
  const toggleSpare = () => {
    tap();
    const next = !backSpareToday;
    setBackSpareToday(next);
    if (!running && todaySession && !todaySession.completedAt && !todaySession.edited)
      compose({ wish: todaySession.wish, backSafe: lastBackRed || next });
  };

  // Rücken: ein Schalter in der Umbau-Zeile; nach roter Ampel steht statt
  // des Schalters der Grund. Bei aktiver Schonung zusätzlich der Weg zum
  // gewichtsfreien Reset.
  const spareEl = (
    <>
      {rueckenHeute || lastBackRed ? (
        <p className="flex basis-full items-center gap-1.5 text-sm text-warnung">
          <ShieldAlert size={16} aria-hidden /> {rueckenHeute ? "Rückenschonung nach deinem Morgencheck" : "Rückenschonung aktiv, letzte Einheit „rot“"}
        </p>
      ) : (
        <Pressable
          onClick={toggleSpare}
          aria-pressed={backSpareToday}
          className={cn(
            "flex min-h-11 items-center gap-2 rounded-pill px-4 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
            backSpareToday ? "bg-strong text-on-strong" : "bg-surface-1 text-fg",
          )}
        >
          <ShieldCheck size={16} aria-hidden /> Rücken schonen
        </Pressable>
      )}
      {backSafeActive && !activeGym?.nurLifeFitness && !sessionLocked && (
        <Pressable
          onClick={() => {
            tap();
            compose({ variant: "reset" });
          }}
          className="flex min-h-11 basis-full items-center gap-1 rounded-pill text-sm font-semibold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        >
          <ChevronRight size={16} aria-hidden /> Oder: Rücken-Reset ganz ohne Gewichte
        </Pressable>
      )}
    </>
  );

  const actionCards = coach.filter((c) => (c.severity !== "info" || c.action) && !(activeGym?.nurLifeFitness && c.action === "back-reset"));
  const formEinstellen = settings.autoregOn && !running && !frageOffen && !liegt && !sessionLocked;
  const fokus = plan?.name.split(" · ").slice(1).join(" · ") || plan?.name;
  const bereich = plan?.name.includes(" · ") ? plan.name.split(" · ")[0] : "";
  const hinweis = plan?.source === "fallback" && plan.variant === "normal"
    ? plan.items.find(it => it.why?.includes("Wochenziel") || it.why?.includes("Tage nicht dran"))?.why
    : undefined;
  const grund = !running && todaySession?.variant === "exam" && plan?.variant === "normal" ? plan.briefing
    : deloadActive ? phase.focus
    : running ? "Setze dein Training beim nächsten offenen Satz fort."
    : backSafeActive ? "Die Vorschläge berücksichtigen heute deinen Rücken."
    : geschont.length ? "ATLAS spart die geschonten Muskeln bei seinen Vorschlägen aus."
    : todayReadiness && readinessScale.cap ? "Wegen deiner Tagesform ist die Belastung heute geringer."
    : hinweis || plan?.briefing || plan?.items.find(it => it.why)?.why;

  return (
    <div className="relative">
      <header className="mb-3">
        <div className="flex items-baseline justify-between gap-2 text-3xs font-bold text-muted">
          <span className="truncate">{studio ? `${studio.name} · ${studio.studioHanteln ? "Geräte & Hanteln" : "Life Fitness"}` : "Deine Einheit heute"}</span>
          <span className="whitespace-nowrap tabular-nums">{plattenDatum}</span>
        </div>
        <h1 className="mt-2 hyphens-auto break-words font-display text-3xl font-extrabold leading-tight text-fg">
          {frageOffen ? (
            "Wo trainierst du heute?"
          ) : !todaySession ? (
            "Einheit wird zusammengestellt …"
          ) : todaySession.completedAt ? (
            <>
              <mark className="box-decoration-clone rounded-kachel border-dick border-rand bg-sonne px-1.5 text-sonne-auf">
                Geschafft.
              </mark>
            </>
          ) : !plan?.items.length ? (
            "Dein Training heute"
          ) : (
            <>
              {bereich && <span className="mb-1 block text-base text-fg">{bereich}</span>}
              <mark className="box-decoration-clone rounded-kachel border-dick border-rand bg-sonne px-1.5 text-sonne-auf">
                {fokus}
              </mark>
            </>
          )}
        </h1>
        {!frageOffen && !todaySession?.completedAt && plan && plan.items.length > 0 && (
          <p data-testid="heute-bestand" className="mt-2 text-sm tabular-nums text-muted">
            Einheit {plattenNr} · {plan.items.length} {plan.items.length === 1 ? "Übung" : "Übungen"} · {saetzeGesamt} {saetzeGesamt === 1 ? "Satz" : "Sätze"} ·{" "}
            {estimatedMin} Min
          </p>
        )}
        {grund && !!plan?.items.length && !frageOffen && !todaySession?.completedAt && !liegt && (
          <div className="mt-2 text-sm leading-snug text-fg">
            {grund.length > 150 ? (
              <details>
                <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-ink">
                  Warum dieser Plan?
                </summary>
                {grund}
              </details>
            ) : <p>{grund}</p>}
          </div>
        )}
      </header>
      {!running && !liegt && <MorgenFrage />}

      {frageOffen && <WochenLeiste log={log} />}

      {mehrereOrte && !frageOffen && (
        <Segment
          label="Trainingsort heute"
          options={gyms.map((g) => ({ value: g.id, label: g.name }))}
          value={activeGym?.id}
          onChange={(id) => {
            tap();
            waehleOrt(id);
          }}
          disabled={!!running}
          className="mb-4"
        />
      )}

      {veraltet && !fremderPlan && !sessionLocked && todaySession?.edited && todaySession.ort && activeGym && (
        <div className="mb-4 rounded-card border-dick border-rand bg-surface-1 px-4 py-3">
          <p className="text-sm leading-snug text-fg">
            {todaySession.ort.id !== activeGym.id
              ? `Diese Einheit ist für ${todaySession.ort.name} geplant.`
              : `Die Geräte für ${activeGym.name} haben sich geändert.`}
            {fehlendHier > 0 &&
              ` ${fehlendHier} ${fehlendHier === 1 ? "Übung geht" : "Übungen gehen"} hier nicht.`}
          </p>
          <Pressable
            onClick={() => {
              tap();
              compose({ wish: todaySession.wish, variant: todaySession.variant });
            }}
            className="mt-2 flex min-h-11 items-center rounded-pill text-sm font-semibold text-fg underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            Für {activeGym.name} neu zusammenstellen
          </Pressable>
        </div>
      )}

      {frageOffen && (
        <OrtFrage
          gyms={gyms}
          zuletztId={activeGym?.id}
          allLib={allLib}
          disabled={disabledExercises}
          onWaehle={waehleHeute}
        />
      )}

      {chips.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          {chips.map((c, i) => (
            <Chip key={i} tone={c.tone}>
              {c.text}
            </Chip>
          ))}
        </div>
      )}

      {liegt && (
        <OffeneEinheit
          state={liegt}
          busy={liegtBusy}
          onSpeichern={() => void speichereLiegt()}
          onVerwerfen={verwerfeLiegt}
        />
      )}

      {/* Weg zurück ins Training nur, wenn die Karte ihn nicht schon trägt
          („Weiter geht’s“) — etwa wenn die Einheit gestern Abend
          begann und heute noch die Ortsfrage steht. */}
      {running && (frageOffen || !todaySession || !!todaySession.completedAt) && (
        <Pressable
          onClick={start}
          aria-busy={startet}
          disabled={startet}
          className="mb-4 flex min-h-12 w-full items-center justify-between gap-3 rounded-card border-dick border-rand bg-surface-1 px-4 py-3 text-left"
        >
          <span className="min-w-0 truncate text-sm text-fg">
            Einheit läuft · {running.session.name}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-fg">
            {startet ? "Öffnet …" : "Fortsetzen"} <ChevronRight size={16} />
          </span>
        </Pressable>
      )}

      {!frageOffen && !todaySession?.completedAt && !liegt && (
        <div className="mb-3 flex divide-x divide-line-card overflow-hidden rounded-inner border border-line-card bg-surface-1">
          {formEinstellen && (
            <Pressable
              type="button"
              onClick={() => setCheckIn(true)}
              aria-haspopup="dialog"
              aria-label={todayReadiness ? "Tagesform ändern" : "Tagesform prüfen"}
              className="flex min-h-14 w-full min-w-0 flex-col items-start gap-1 px-3 py-2.5 text-left focus-visible:ring-inset"
            >
              <span className="flex w-full items-center gap-1.5 font-display text-sm font-extrabold leading-tight">
                <Gauge size={16} aria-hidden className="shrink-0 text-accent-ink" /> Tagesform
                <ChevronRight className="ml-auto shrink-0 text-muted" size={16} aria-hidden />
              </span>
              <span className={cn("text-xs leading-snug", todayReadiness ? "text-muted" : "font-bold text-accent-ink")}>
                {todayReadiness ? tagesformText(todayReadiness) : "Jetzt prüfen"}
              </span>
            </Pressable>
          )}
          <MuskelErholung kompakt erholung={erholung} onChange={setErholungsWahl} disabled={!!running} />
        </div>
      )}
      {formEinstellen && checkIn && (
        <ReadinessGate
          open
          vorab
          onClose={() => setCheckIn(false)}
          onSubmit={(werte, schonen) => {
            setReadiness(werte);
            setBackSpareToday(schonen);
            setCheckIn(false);
          }}
        />
      )}

      {/* Die heutige Einheit — das eine Herzstück der Seite. */}
      {frageOffen ? null : todaySession?.completedAt ? (
        <Card className="mb-4 p-5">
          <p className="flex items-center gap-2 text-3xs font-bold text-muted">
            <CheckCircle2 size={16} className="text-erfolg" aria-hidden /> Heute erledigt
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-fg">
            {todaySession.name}
          </h2>
          <p className="mt-1 text-sm text-muted">
            Die Einheit ist gespeichert. Erholung gehört dazu — morgen stellt
            ATLAS die nächste zusammen.
          </p>
          <Pressable
            onClick={() => compose()}
            className="mt-4 flex min-h-11 items-center gap-2 rounded-pill border border-line px-4 text-sm font-semibold text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            <RefreshCw size={16} aria-hidden /> Noch eine Einheit
          </Pressable>
        </Card>
      ) : todaySession && plan && plan.items.length > 0 ? (
        <SessionCard
          ref={vorschau}
          session={plan}
          entries={running?.entries}
          allLib={allLib}
          onEdit={() => setEditing(true)}
          onRegenerate={(wish) => compose({ wish })}
          regenerating={composing}
          atlasFehler={atlasFehler}
          locked={!!running}
          spareSlot={spareEl}
          supersatzSlot={!running && !phase.due && !phase.returning && !backSafeActive && !readinessScale.cap && (
            <SupersatzWahl
              session={plan}
              allLib={allLib}
              budget={settings.timeBudgetMin}
              onChange={(paar) => {
                if (!bereinigt) return;
                tap();
                setTodaySession({ ...bereinigt, edited: true, supersatz: paar });
              }}
            />
          )}
        />
      ) : (
        <Card className="mb-4 p-5">
          <p className="text-3xs font-bold text-muted">
            Trainingsplan
          </p>
          {todaySession && !composing ? (
            <>
              <p className="my-3 text-sm text-muted">
                {geschont.length
                  ? "Heute ist kein passender Kraftplan übrig. Gönn dir einen Ruhetag oder prüfe oben deine Muskelerholung."
                  : "Für deine Geräte und Schonbereiche gibt es gerade keinen passenden Kraftplan. Du kannst eine Übung selbst auswählen oder die Geräte am Ort prüfen."}
              </p>
              {activeGym?.nurLifeFitness && todaySession.edited && !veraltet && (
                <Pressable className="min-h-11 font-bold underline" onClick={() => compose()}>Mit Life Fitness neu planen</Pressable>
              )}
              <Pressable className="min-h-11 font-bold underline" onClick={() => setEditing(true)}>
                Einheit bearbeiten
              </Pressable>
              <Pressable className="ml-3 min-h-11 font-bold underline" onClick={() => router.push("/settings")}>
                Orte &amp; Geräte
              </Pressable>
            </>
          ) : <p className="mt-2 text-sm text-muted">ATLAS stellt die Einheit zusammen …</p>}
        </Card>
      )}

      {!frageOffen && !running && !liegt && <PlateauHinweis plan={startbereit && !running && !startet && !veraltet && !composing ? plan : null} />}

      {deloadActive && !frageOffen && (!plan?.items.length || todaySession?.completedAt) && (
        <p role="status" className="mb-4 text-sm leading-relaxed text-muted">
          <strong className="text-fg">Entlastungswoche aktiv.</strong> {phase.focus}
        </p>
      )}

      {actionCards.length > 0 && (
        <div className="mb-4 space-y-2">
          <AnimatePresence initial={false}>
            {actionCards.map((c) => (
              <motion.div
                key={c.kind + (c.exId ?? "")}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                transition={SPRING.panel}
              >
                <CoachCard
                  card={c}
                  onAccept={
                    c.action === "deload"
                      ? acceptDeload
                      : c.action === "exam"
                        ? () => {
                            acceptExam();
                            compose({ variant: "exam" });
                          }
                        : c.action === "back-reset"
                          ? () => compose({ variant: "reset" })
                          : undefined
                  }
                  onDismiss={() => dismissCard(c)}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {!frageOffen && <WochenLeiste log={log} />}
      {log.length > 0 && (
        <>
          <Pressable
            type="button"
            aria-expanded={wochenOffen}
            className="mb-2 flex min-h-12 w-full items-center gap-2 rounded-pill px-3 text-sm font-semibold text-fg"
            onClick={() => zeigeWochen(!wochenOffen)}
          >
            <CalendarDays size={16} aria-hidden /> Die letzten fünf Wochen
            <ChevronDown size={16} aria-hidden className={cn("ml-auto", wochenOffen && "rotate-180")} />
          </Pressable>
          {wochenOffen && <StreakCalendar log={log} />}
        </>
      )}

      {/* Zeit + Start über der Tab-Leiste — nie während der Ortsfrage (erst
          wählen, dann komponieren) und nicht für eine erledigte Einheit. */}
      {startbereit && (
        <StartDock
          slot={navSlot}
          budgetMin={settings.timeBudgetMin}
          onBudget={waehleZeit}
          onPreview={() => vorschau.current?.()}
          onStart={start}
          startet={startet}
          locked={!!running}
        />
      )}

      {todaySession && editing && (
        <SessionEditSheet
          open={editing}
          onClose={() => setEditing(false)}
          session={erholterPlan ?? todaySession}
          allLib={allLib}
          has={has}
          onChange={setTodaySession}
        />
      )}
    </div>
  );
}

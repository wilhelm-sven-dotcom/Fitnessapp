"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DEFAULT_EQUIP, EQUIP_LIST, LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { coachCards, type CoachCard } from "@/lib/advisor";
import { fatigueState } from "@/lib/fatigue";
import { ENTLASTUNG_TAGE, phaseState, type PhaseState } from "@/lib/periodization";
import {
  generateMissionTargets,
  reviewMission,
  sessionDebrief,
  trainerState,
  weekKeyOf,
  type StoredMission,
  type TrainerInput,
  type TrainerState,
} from "@/lib/trainer";
import { cardioAdvice, type CardioAdvice } from "@/lib/cardio-advice";
import {
  resolveDailySession,
  todayKey,
  type DailySession,
} from "@/lib/session-model";
import { supersatzErsparnisSek } from "@/lib/supersaetze";
import { istLiegengeblieben, planZumStart, withDeload, type ActiveSessionState } from "@/lib/active-session";
import { TAG_MS } from "@/lib/zeit";
import { wochenziel } from "@/lib/wochenziel";
import { muskelErholung, schontMuskeln, type Erholung, type ErholungsWahl } from "@/lib/erholung";
import { erkennePlateaus, type Plateau } from "@/lib/plateau";
import { schoneMuskeln } from "@/lib/tagesplan";
import {
  ergaenze,
  nachDatum,
  nurTexte,
  ohneZugaenge,
  pruefeChat,
  pruefeSpruenge,
  vereinige,
  type ChatZeile,
  type ImportModus,
} from "@/lib/datensicherung";
import type { JumpEntry } from "@/lib/jump";
import {
  NEUTRAL_SCALE,
  band,
  scaleFor,
  type ReadinessScale,
} from "@/lib/readiness";
import { lastPerfOf, lastPerfRelatedOf } from "@/lib/last-perf";
import { estimateSessionMin, sessionMinutes } from "@/lib/session-time";
import { setCueVolume as setBeepCueVolume } from "@/lib/beep";
import { setTrainingVibration } from "@/lib/haptics";
import { weeklyMuscleVolume, type MuscleVolume } from "@/lib/volume";
import { trainingLevel } from "@/lib/achievements";
import { mergeCloudLocal } from "@/lib/merge";
import {
  cleanEquip, ensureOrte, freierOrtsname, gewichtsstufe, hasFuer, ortSignatur,
  LF_GEWICHTSSTUFE, mitLifeFitnessModus, mitOrtsbezug, mitOrtsnamen, nurStudioOrt, ORT_STUDIO_ID,
} from "@/lib/orte";
import { modellPlan, passtZumStudio } from "@/lib/lf-uebernahme";
import { eindeutigesModell, modelleFuer } from "@/lib/life-fitness";
import { availableExercises } from "@/lib/today-session";
import { prTimeline } from "@/lib/records";
import {
  sanitizeBody,
  sanitizeCardio,
  sanitizeCustom,
  sanitizeGyms,
  sanitizeSessions,
  sanitizeStringMap,
  sanitizeVideoMap,
} from "@/lib/sanitize";
import { weeklySetStats } from "@/lib/set-plan";
import { sessionVolume } from "@/lib/stats";
import { stabiEintraege } from "@/lib/ruecken-stabi";
import {
  aktualisiereAuswertungen,
  korrigiereVerlauf,
  type VerlaufStelle,
} from "@/lib/verlauf-korrektur";
import {
  KEYS,
  SPEICHER_VOLL,
  storage,
  cloudKonto,
  cloudLeeren,
  cloudLeerenOffen,
  cloudOffen,
  cloudOffenErledigt,
  cloudPull,
  cloudPushAll,
  merkeCloudLeeren,
  setzeCloudKonto,
} from "@/lib/storage";
import { toast } from "@/lib/toast";
import { gespeicherteGewichtTipps } from "@/lib/atlas/gewichtstipps";
import { beantworteMorgen, morgenCheck, type MorgenWahl } from "@/lib/ruecken-verlauf";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { isCloudConfigured, loadSupabase } from "@/lib/supabase";
import { leseAnmeldeEingabe } from "@/lib/anmeldung";
import { deletePhoto, leereCloudFotos, leereFotos } from "@/lib/photo-store";
import { applyTheme, type ThemePref } from "@/lib/theme";
import { mergeCardio } from "@/lib/cardio";
import type { SpotifyAuth } from "@/lib/spotify";
import type {
  AppSettings,
  AthleteProfile,
  BodyMetric,
  CardioSession,
  EquipKey,
  Readiness,
  Exercise,
  GymProfile,
  LastPerf,
  ModellKey,
  RelatedPerf,
  LoggedSession,
  Muscle,
  Pattern,
  SessionExercise,
  SetEntry,
  Template,
  Unit,
} from "@/lib/types";

/** Editor-Eingabe für eine eigene Übung — wird im Provider gehärtet. */
export interface CustomExerciseInput {
  name: string;
  pattern: Pattern;
  unit: Unit;
  weighted: boolean;
  req: string[];
  muscle?: Muscle;
  muscleSecondary?: Muscle;
  sets?: number;
  repLow?: number;
  repHigh?: number;
  cue?: string;
  steps?: string[];
  back?: string;
  easier?: string;
  backCaution?: boolean;
}

/** What a just-saved session achieved — feeds the "Sieger-Moment" takeover. */
export interface SessionSummary {
  /** Nur die wirklich gespeicherte Einheit für den lokalen Export. */
  gespeichert?: LoggedSession;
  sets: number;
  tonnage: number; // kg moved this session
  prs: number; // records set today
  levelBefore: number;
  levelAfter: number;
  xpPctFrom: number; // 0..1 progress toward next level, before/after
  xpPctTo: number;
  weekSets: number;
  weekTarget: number;
  /** ATLAS-Debrief (3 Zeilen) — auch an der LoggedSession persistiert. */
  debrief: string[];
  /** Dauer in Minuten (fehlt, wenn der Start unplausibel war). */
  durationMin?: number;
}

export interface ExportEnvelope {
  schemaVersion: number;
  exportedAt: string;
  log: LoggedSession[];
  equip: EquipKey[];
  custom: Exercise[];
  body: BodyMetric[];
  cardio: CardioSession[];
  gyms: GymProfile[];
  exerciseVideos: Record<string, string>;
  exerciseNotes: Record<string, string>;
  /** Eigene YouTube-Links je Aufwärm-Drill (additiv — alte Backups bleiben gültig). */
  warmupVideos?: Record<string, string>;
  /** Ohne die Zugänge zu Strava und Spotify (lib/datensicherung.ts). */
  settings?: AppSettings;
  /** Ab Fassung 4: was vorher im Export fehlte. */
  disabledExercises?: string[];
  hiddenCardio?: string[];
  jumps?: JumpEntry[];
  mission?: StoredMission | null;
  chat?: ChatZeile[];
}

const DEFAULT_SETTINGS: AppSettings = {
  timeBudgetMin: 25,
  autoregOn: true,
  voiceCues: false,
  theme: "light",
};

/** Import-Fenster: die letzten 4 Wochen an Strava-Einheiten behalten —
 *  so lange schaut die Belastungs-Kurve zurück (lib/fatigue.ts). Mit 2 Wochen
 *  zählte Ausdauer voll in die letzten 7 Tage, aber nur halb in den
 *  4-Wochen-Schnitt: die Kurve zeigte dauerhaft zu viel Belastung.
 *  Manuell Eingetragenes bleibt IMMER (das hat der Nutzer selbst erfasst). */
const IMPORT_WINDOW_MS = 28 * TAG_MS;
function pruneOldImports(list: CardioSession[]): CardioSession[] {
  const cutoff = Date.now() - IMPORT_WINDOW_MS;
  return list.filter(
    (c) => c.source === "manual" || new Date(c.date).getTime() >= cutoff,
  );
}

type StravaTokens = NonNullable<AppSettings["strava"]>;
/** So alt darf der letzte Strava-Abgleich sein, bevor die App selbst nachsieht. */
const STRAVA_ABSTAND_MS = 6 * 60 * 60 * 1000;
/** Server-Roundtrip für alle Strava-Aktionen — zustandsfrei, lebt außerhalb
 *  der Komponente, damit die API-Objekte sauber memoisierbar sind. */
async function stravaPost(payload: Record<string, unknown>) {
  const res = await fetch("/api/strava", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as {
    ok: boolean;
    error?: string;
    reauth?: boolean;
    tokens?: StravaTokens;
    rides?: CardioSession[];
  };
}

/** Eingaben des Editors härten und in eine vollwertige Übung gießen —
 *  eigene Übungen sind erstklassig (Muskel, Equipment, Content) und fließen
 *  über `allLib` automatisch in Pools, Volumen und den ATLAS-Katalog. */
function buildCustom(id: string, data: CustomExerciseInput): Exercise {
  const unit: Unit = data.unit === "Sek" ? "Sek" : "Wdh";
  const clampInt = (v: unknown, lo: number, hi: number, dflt: number) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt;
  };
  const repLow = clampInt(data.repLow, 1, 180, unit === "Sek" ? 20 : 8);
  const repHigh = clampInt(data.repHigh, repLow, 180, Math.max(repLow, unit === "Sek" ? 45 : 12));
  const validReq = new Set<string>([...EQUIP_LIST.map((e) => e.key), "machine", "weight"]);
  const req = (data.req ?? []).filter((t) => validReq.has(t));
  const ex: Exercise = {
    id,
    name: data.name.trim().slice(0, 60) || "Eigene Übung",
    pattern: data.pattern,
    tag: "Eigene",
    req: req.length ? req : ["none"],
    weighted: !!data.weighted,
    sets: clampInt(data.sets, 1, 6, 3),
    repLow,
    repHigh,
    unit,
    cue: (data.cue ?? "").trim().slice(0, 160) || "Eigene Übung — sauber und kontrolliert ausführen.",
    steps: (data.steps ?? [])
      .map((s) => s.trim().slice(0, 160))
      .filter(Boolean)
      .slice(0, 4),
    back: (data.back ?? "").trim().slice(0, 160),
    easier: (data.easier ?? "").trim().slice(0, 160),
    custom: true,
  };
  if (data.muscle) ex.muscle = data.muscle;
  if (data.muscleSecondary && data.muscleSecondary !== data.muscle)
    ex.muscleSecondary = data.muscleSecondary;
  if (data.backCaution) ex.backCaution = true;
  return ex;
}

interface TrainingContextValue {
  log: LoggedSession[];
  equip: EquipKey[];
  exerciseVideos: Record<string, string>;
  exerciseNotes: Record<string, string>;
  /** Eigene YouTube-Links je Aufwärm-Drill (Aufwärm-Player). */
  warmupVideos: Record<string, string>;
  body: BodyMetric[];
  loading: boolean;
  saving: boolean;
  allLib: Exercise[];
  has: (k: string) => boolean;
  settings: AppSettings;
  todayReadiness: Readiness | null;
  readinessScale: ReadinessScale;
  muscleVolumes: MuscleVolume[];
  coach: CoachCard[];
  cardioAdvice: CardioAdvice;
  phase: PhaseState;
  /** Läuft gerade eine Entlastungswoche (sieben Tage ab Start)? */
  deloadActive: boolean;
  trainer: TrainerState;
  mission: StoredMission | null;
  weekCount: number;
  weekTarget: number;
  erholung: Erholung;
  geschont: Muscle[];
  heuteDeaktiviert: string[];
  setErholungsWahl: (wahl: ErholungsWahl) => void;
  plateaus: Plateau[];
  daysAgo: number | null;
  lastBackRed: boolean;
  /** „Rücken heute schonen" — manueller Tages-Schalter (Session-scoped). */
  backSpareToday: boolean;
  setBackSpareToday: (on: boolean) => void;
  /** Rücken-Schonung heute aktiv — Ampel-rot ODER manueller Tages-Schalter. */
  backSafeActive: boolean;
  rueckenHeute: boolean;
  meldeRuecken: (gestern: string, wert: MorgenWahl) => Promise<boolean>;
  lastPerf: (id: string, modell?: ModellKey) => LastPerf | null;
  /** Nur für die Anzeige — siehe RelatedPerf; speist NIE die Empfehlung. */
  lastPerfRelated: (id: string) => RelatedPerf | null;
  /** Gerät an einem Ort an/aus — ohne `gymId` am aktiven Ort. */
  toggleEquip: (k: EquipKey, gymId?: string) => void;
  /** Gesamte Geräteliste eines Orts nach Bestätigung im Katalog ersetzen. */
  ersetzeOrtGeraete: (gymId: string, keys: EquipKey[]) => void;
  /** Mehrere Geräte eines Orts auf einmal an- oder abwählen (Sammelknopf). */
  setOrtGeraete: (keys: readonly EquipKey[], on: boolean, gymId?: string) => void;
  /** Ort plant nur an Geräten (Maschinen + Kabelzug). */
  setNurGeraete: (on: boolean, gymId?: string) => void;
  /** Auf die ausgewählten Life-Fitness-Modelle beschränken. */
  setNurLifeFitness: (id: string, an: boolean) => void;
  /** Eigenes Foto eines Geräts setzen (photo-store-Id) oder entfernen (null). */
  setGeraetFoto: (geraet: string, photoId: string | null) => void;
  setGeraetewerte: (schluessel: string, werte: NonNullable<AppSettings["geraetewerte"]>[string] | null) => void;
  addCustom: (data: CustomExerciseInput) => void;
  updateCustom: (id: string, data: CustomExerciseInput) => void;
  removeCustom: (id: string) => void;
  /** Deaktivierte Übungs-Ids — raus aus Planung/Tausch, sichtbar im Katalog. */
  disabledExercises: string[];
  toggleExerciseDisabled: (id: string) => void;
  /** Die Liste der im Katalog ausgeblendeten Übungen ersetzen (leer = alle
   *  wieder planbar; die alte Liste = Rückgängig). */
  setzeAusgeblendeteUebungen: (ids: string[]) => void;
  setExerciseVideo: (exId: string, url: string | null) => void;
  setWarmupVideo: (drillId: string, url: string | null) => void;
  setExerciseNote: (exId: string, note: string | null) => void;
  /** Trainingsorte (Zuhause, Studio, …). */
  gyms: GymProfile[];
  /** Der Ort, an dem heute trainiert wird — seine Geräte sind `equip`. */
  activeGym: GymProfile | null;
  /** Nur die gewählten Maschinen eines Studios anbieten, andere Orte behalten. */
  nurStudio: boolean;
  setNurStudio: (id: string | null) => void;
  setStudioHanteln: (an: boolean) => void;
  /** „Wo trainierst du heute?“ — setzt den aktiven Ort. */
  waehleOrt: (id: string) => void;
  /** Neuen Ort anlegen (wechselt NICHT den heutigen Ort) — liefert die Id. */
  addGym: (name: string, equipPreset?: EquipKey[]) => string;
  renameGym: (id: string, name: string) => void;
  studioEinrichten: (name: string) => void;
  removeGym: (id: string) => void;
  /** Den Live-State des Runners als LoggedSession speichern (leer → null). */
  /** Speichert die Einheit in den Verlauf. `null`: es stand kein Arbeitssatz
   *  drin. WIRFT, wenn das Gerät nicht speichern konnte (Speicher voll) —
   *  die laufende Einheit bleibt dann erhalten. */
  saveActiveSession: (state: ActiveSessionState) => Promise<SessionSummary | null>;
  /** KI-Debrief nachträglich an die zuletzt gespeicherte Einheit schreiben. */
  amendLastDebrief: (lines: string[]) => void;
  /** Laufende Einheit verwerfen: lokalen Live-State und Tages-Flags räumen. */
  discardActive: () => void;
  korrigiereSatz: (stelle: VerlaufStelle, neu: SetEntry | null) => Promise<boolean>;
  deleteSession: (realIdx: number) => Promise<void>;
  resetAll: () => Promise<void>;
  setBudget: (min: number) => void;
  setVoiceCues: (on: boolean) => void;
  setCueVolume: (v: number) => void;
  setCountdownOption: (feld: "medienSchluss" | "countdownVibration", an: boolean) => void;
  setTechnikVorlesen: (an: boolean) => void;
  setTempoSignal: (an: boolean) => void;
  setBewegungstempo: (id: string, tempo?: { hin: number; zurueck: number }) => void;
  setKraftziele: (ziele: NonNullable<AppSettings["kraftziele"]>) => void;
  setTheme: (t: ThemePref) => void;
  setZoetrope: (on: boolean) => void;
  setSplash: (v: NonNullable<AppSettings["splash"]>) => void;
  /** Gewichtsstufe des heutigen Orts (lib/orte.ts `gewichtsstufe`). */
  weightStep: number;
  /** Separate Hantelstufe im Studio, sonst gilt die normale Ortsstufe. */
  hantelStep: number | undefined;
  setHantelStep: (step: number) => void;
  /** Setzt die Gewichtsstufe eines Orts (Vorgabe: der heutige). */
  setWeightStep: (step: number, gymId?: string) => void;
  setBikeWarmup: (on: boolean) => void;
  setKeepAwake: (on: boolean) => void;
  setDuckSpotify: (on: boolean) => void;
  setAiPlanning: (on: boolean) => void;
  /** EIN Schalter für ATLAS im Training: Zuspruch zwischen den Sätzen UND
   *  Live-Reaktion — schreibt beide Felder in einem Settings-Write. */
  setAtlasImTraining: (on: boolean) => void;
  /** Die heutige, frisch komponierte Einheit (ATLAS / Fallback / manuell). */
  todaySession: DailySession | null;
  /** Persistiert mit (KEYS.today). `null` löscht die heutige Einheit. */
  setTodaySession: (s: DailySession | null) => void;
  jumps: JumpEntry[];
  addJump: (heightCm: number) => void;
  setUserName: (name: string) => void;
  setAthleteProfile: (patch: Partial<AthleteProfile>) => void;
  completeOnboarding: (name?: string, profile?: Partial<AthleteProfile>) => void;
  setReadiness: (r: Readiness) => void;
  acceptDeload: () => void;
  acceptExam: () => void;
  dismissCard: (card: CoachCard) => void;
  addBodyMetric: (m: BodyMetric) => Promise<void>;
  deleteBodyMetric: (idx: number) => Promise<void>;
  exportData: () => Promise<ExportEnvelope>;
  /** Spielt eine Export-Datei ein: „ergaenzen“ (Vorgabe) fügt Fehlendes
   *  hinzu, „ersetzen“ setzt das Gerät auf den Stand der Datei. */
  importData: (raw: unknown, modus?: ImportModus) => Promise<boolean>;
  /** Tauscht den Verlauf gegen die Sicherung (lib/storage.ts). Ein zweiter
   *  Aufruf macht den ersten rückgängig. */
  holeSicherung: () => Promise<boolean>;
  cardio: CardioSession[];
  addManualCardio: (entry: Omit<CardioSession, "id" | "source">) => Promise<void>;
  removeCardio: (id: string) => Promise<void>;
  strava: StravaApi;
  spotify: SpotifyApi;
  cloud: CloudApi;
}

export interface CloudApi {
  configured: boolean;
  email: string | null;
  busy: boolean;
  signIn: (email: string) => Promise<{ ok: boolean; error?: string }>;
  verifyCode: (email: string, token: string) => Promise<{ ok: boolean; error?: string }>;
  signInWithPassword: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  /** Konto direkt mit Passwort anlegen. `mailNoetig` = Supabase besteht auf
   *  einer Bestätigungsmail; ohne das Flag ist man sofort angemeldet. */
  signUp: (
    email: string,
    password: string,
  ) => Promise<{ ok: boolean; error?: string; mailNoetig?: boolean }>;
  setPassword: (password: string) => Promise<{ ok: boolean; error?: string }>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
}

export interface StravaApi {
  connected: boolean;
  athlete: string | null;
  busy: boolean;
  /** Strava hat die Anmeldung zurückgewiesen: neu verbinden. */
  needsReauth: boolean;
  /** Exchange the OAuth authorization code, store tokens, pull activities. */
  connect: (code: string) => Promise<{ ok: boolean; error?: string }>;
  syncNow: () => Promise<{ ok: boolean; error?: string }>;
  disconnect: () => void;
}

export interface SpotifyApi {
  /** True when NEXT_PUBLIC_SPOTIFY_CLIENT_ID is set — otherwise fully inert. */
  configured: boolean;
  auth: SpotifyAuth | undefined;
  connect: (auth: SpotifyAuth) => Promise<void>;
  disconnect: () => Promise<void>;
}

const TrainingContext = createContext<TrainingContextValue | null>(null);

export function useTraining(): TrainingContextValue {
  const ctx = useContext(TrainingContext);
  if (!ctx) throw new Error("useTraining must be used within TrainingProvider");
  return ctx;
}

export function TrainingProvider({ children }: { children: React.ReactNode }) {
  const [protokoll, setLog] = useState<LoggedSession[]>([]);
  // Eine gestreamte Antwort gehört genau zum Stand direkt nach ihrem Save.
  const debriefZiel = useRef<{
    basis: LoggedSession[]; gespeichert: LoggedSession[]; einheit: LoggedSession;
  } | null>(null);
  // Flache Geräteliste: nur noch Spiegel/Fallback. Die Wahrheit sind die
  // Geräte des aktiven Orts (siehe `equip` weiter unten, lib/orte.ts).
  const [equipFlat, setEquipFlat] = useState<EquipKey[]>(DEFAULT_EQUIP);
  const [custom, setCustom] = useState<Exercise[]>([]);
  const [body, setBody] = useState<BodyMetric[]>([]);
  const [cardio, setCardio] = useState<CardioSession[]>([]);
  // IDs gelöschter Import-Einheiten — der Strava-Sync überspringt sie, sonst
  // käme eine gelöschte (oder doppelte) Fahrt beim nächsten Sync zurück.
  const [hiddenCardio, setHiddenCardio] = useState<string[]>([]);
  const [disabledExercises, setDisabledExercises] = useState<string[]>([]);
  const [gyms, setGyms] = useState<GymProfile[]>([]);
  const log = useMemo(() => mitOrtsbezug(protokoll, gyms), [protokoll, gyms]);
  const [exerciseVideos, setExerciseVideos] = useState<Record<string, string>>({});
  const [warmupVideos, setWarmupVideos] = useState<Record<string, string>>({});
  const [exerciseNotes, setExerciseNotes] = useState<Record<string, string>>({});
  const [stravaBusy, setStravaBusy] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  // Der JÜNGSTE Stand der Einstellungen. Wer nach einem `await` schreibt
  // (Strava, Spotify) oder zweimal im selben Handler, darf nicht auf dem Stand
  // des letzten Renders aufbauen — sonst verschwindet die Änderung dazwischen.
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS);
  const cardioRef = useRef<CardioSession[]>([]);
  const hiddenCardioRef = useRef<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [todaySession, setTodaySessionState] = useState<DailySession | null>(null);
  const [jumps, setJumps] = useState<JumpEntry[]>([]);
  // Ein vorab ausgefüllter Check-in gilt bis zum Tageswechsel oder Abschluss.
  // Eine bereits gestartete Einheit behält ihre eigene Momentaufnahme.
  const [checkIn, setCheckIn] = useState<{ tag: string; wert: Readiness } | null>(null);
  const [rueckenTag, setRueckenTag] = useState<string | null>(null);
  const kalendertag = todayKey();
  const todayReadiness = checkIn?.tag === kalendertag ? checkIn.wert : null;
  const rueckenHeute = useMemo(() => !!morgenCheck(log, new Date(kalendertag + "T12:00:00"))?.schonen, [log, kalendertag]);
  const backSpareToday = rueckenHeute || rueckenTag === kalendertag;
  const [dismissed, setDismissed] = useState<string[]>([]);

  // Read every key from the local cache into state. Reused after a cloud pull.
  const [mission, setMission] = useState<StoredMission | null>(null);

  const loadAll = useCallback(async () => {
    const [l, e, cu, b, s, ca, hc, gy, ev, mi, en, td, dx, wv] = await Promise.all([
      storage.getJSON<LoggedSession[]>(KEYS.log, []),
      storage.getJSON<EquipKey[]>(KEYS.equip, DEFAULT_EQUIP),
      storage.getJSON<Exercise[]>(KEYS.custom, []),
      storage.getJSON<BodyMetric[]>(KEYS.body, []),
      storage.getJSON<AppSettings>(KEYS.settings, DEFAULT_SETTINGS),
      storage.getJSON<CardioSession[]>(KEYS.cardio, []),
      storage.getJSON<string[]>(KEYS.hiddenCardio, []),
      storage.getJSON<GymProfile[]>(KEYS.gyms, []),
      storage.getJSON<Record<string, string>>(KEYS.exerciseVideos, {}),
      storage.getJSON<StoredMission | null>(KEYS.mission, null),
      storage.getJSON<Record<string, string>>(KEYS.exerciseNotes, {}),
      storage.getJSON<DailySession | null>(KEYS.today, null),
      storage.getJSON<string[]>(KEYS.disabledExercises, []),
      storage.getJSON<Record<string, string>>(KEYS.warmupVideos, {}),
    ]);
    // Alles durch die Sanitizer VOR setState — vergiftete Sync-/Legacy-Daten
    // dürfen den Render nie erreichen (sonst global-error auf jeder Route).
    // Videos bleiben dabei erhalten (nur Nicht-String-Werte fallen raus).
    setLog(sanitizeSessions(l));
    let equipLoaded = Array.isArray(e) ? e : DEFAULT_EQUIP;
    let gymsLoaded = sanitizeGyms(gy);
    let settingsLoaded =
      s && typeof s === "object" && !Array.isArray(s)
        ? { ...DEFAULT_SETTINGS, ...s }
        : DEFAULT_SETTINGS;
    // Einmal-Migration: Wer eine Langhantel hat, bekommt die Hantelbank
    // dazu — sonst blieben die neuen Bank-Übungen unsichtbar. Respektiert
    // spätere manuelle Abwahl (läuft genau einmal, dann benchMigrated).
    if (!settingsLoaded.benchMigrated) {
      const withBench = (arr: EquipKey[]) =>
        arr.includes("bar") && !arr.includes("bench") ? [...arr, "bench" as EquipKey] : arr;
      equipLoaded = withBench(equipLoaded);
      gymsLoaded = gymsLoaded.map((g) => ({ ...g, equip: withBench(g.equip) }));
      settingsLoaded = { ...settingsLoaded, benchMigrated: true };
      void storage.setJSON(KEYS.equip, equipLoaded);
      void storage.setJSON(KEYS.gyms, gymsLoaded);
      void storage.setJSON(KEYS.settings, settingsLoaded);
    }
    // Einmal-Migration München ’72: Ein gespeichertes "dark" stammt fast immer
    // vom alten Dunkel-Default, nicht von einer bewussten Wahl — der neue helle
    // Grundzustand übernimmt. Wer danach Dunkel wählt, behält es (Flag gesetzt).
    if (!settingsLoaded.themeMigratedM72) {
      settingsLoaded = {
        ...settingsLoaded,
        theme: settingsLoaded.theme === "dark" ? "light" : settingsLoaded.theme,
        themeMigratedM72: true,
      };
      void storage.setJSON(KEYS.settings, settingsLoaded);
    }
    // Orte: „Zuhause“/„Studio“ anlegen, Alt-Namen und Dubletten heilen,
    // `activeGymId` reparieren — VOR dem ersten Render, sonst komponiert die
    // Heute-Seite (Kind-Effekte laufen vor Eltern-Effekten) einmal ohne Orte.
    const orte = ensureOrte(gymsLoaded, equipLoaded, settingsLoaded);
    if (orte.changed) {
      gymsLoaded = orte.gyms;
      settingsLoaded = orte.settings;
      void storage.setJSON(KEYS.gyms, gymsLoaded);
      void storage.setJSON(KEYS.settings, settingsLoaded);
    }
    // Spiegel nachziehen: KEYS.equip folgt dem aktiven Ort.
    const aktivLoaded = gymsLoaded.find((g) => g.id === settingsLoaded.activeGymId);
    if (aktivLoaded && aktivLoaded.equip.join(",") !== equipLoaded.join(",")) {
      equipLoaded = [...aktivLoaded.equip];
      void storage.setJSON(KEYS.equip, equipLoaded);
    }
    setEquipFlat(equipLoaded);
    setCustom(sanitizeCustom(cu));
    setBody(sanitizeBody(b));
    settingsRef.current = settingsLoaded;
    setSettings(settingsLoaded);
    // Nur die letzten 2 Wochen behalten — ältere Importe beim Öffnen wegräumen
    // (und persistieren, wenn wirklich etwas wegfiel), manuelle bleiben.
    const cleanCardio = pruneOldImports(sanitizeCardio(ca));
    setCardio(cleanCardio);
    if (Array.isArray(ca) && cleanCardio.length !== ca.length)
      void storage.setJSON(KEYS.cardio, cleanCardio);
    setHiddenCardio(Array.isArray(hc) ? hc.filter((x): x is string => typeof x === "string") : []);
    setDisabledExercises(
      Array.isArray(dx) ? dx.filter((x): x is string => typeof x === "string") : [],
    );
    setGyms(gymsLoaded);
    setExerciseVideos(sanitizeVideoMap(ev));
    setWarmupVideos(sanitizeVideoMap(wv));
    setExerciseNotes(sanitizeStringMap(en));
    // Mission nur mit einem echten targets-OBJEKT (der Rollover liest
    // mission.targets.weekKey — ein Nicht-Objekt würfe dort).
    if (mi && typeof mi === "object" && mi.targets && typeof mi.targets === "object") setMission(mi);
    // Heutige Einheit: nur übernehmen, wenn sie wirklich von HEUTE ist —
    // eine gestrige komponiert die Startseite frisch.
    if (
      td &&
      typeof td === "object" &&
      td.schemaVersion === 1 &&
      td.date === todayKey() &&
      Array.isArray(td.items)
    )
      setTodaySessionState(td);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Apply theme to <html>; follow system changes when theme is "system".
  // Skip while loading so the pre-paint script's result never flashes over.
  // (Ein Theme-Lock des Fokus-Modus gewinnt innerhalb von applyTheme.)
  useEffect(() => {
    if (loading) return;
    applyTheme(settings.theme);
    if (settings.theme !== "system" || typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyTheme(settings.theme);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [loading, settings.theme]);

  // --- Cloud-Sync: pull on login, seed an empty cloud, observe auth state. ---
  const cloudConfigured = isCloudConfigured();
  const [cloudEmail, setCloudEmail] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);

  const collectLocal = useCallback(async (): Promise<[string, string][]> => {
    const entries: [string, string][] = [];
    for (const k of Object.values(KEYS)) {
      const raw = await storage.getRaw(k);
      if (raw != null) entries.push([k, raw]);
    }
    return entries;
  }, []);

  /** Erster Abgleich mit einem Konto: zusammenführen (beide Seiten haben
   *  Daten), übernehmen (frisches Gerät) oder die leere Cloud befüllen.
   *  `false`: die Cloud war nicht zu erreichen — dann ist nichts geschehen. */
  const pullOrSeed = useCallback(async (): Promise<boolean> => {
    const map = await cloudPull();
    // Nicht erreichbar ist NICHT „leer“: sonst überschriebe ein Gerät ohne
    // Netz beim nächsten Mal die Sicherung mit seinem Stand.
    if (map === null) return false;
    if (Object.keys(map).length) {
      const known = new Set<string>(Object.values(KEYS));
      const localLog = await storage.getJSON<LoggedSession[]>(KEYS.log, []);
      if (localLog.length) {
        // Both sides carry data (device trained before signing in) → MERGE.
        // A blind cloud pull used to silently drop the unsynced local sessions.
        const local: Record<string, string> = {};
        for (const [k, v] of await collectLocal()) local[k] = v;
        const cloudKnown: Record<string, string> = {};
        for (const [k, v] of Object.entries(map)) if (known.has(k)) cloudKnown[k] = v;
        const merged = mergeCloudLocal(cloudKnown, local);
        await Promise.all(Object.entries(merged).map(([k, v]) => storage.setRaw(k, v)));
        await loadAll();
        await cloudPushAll(Object.entries(merged));
      } else {
        // Fresh device → adopt the cloud copy.
        await Promise.all(
          Object.entries(map)
            .filter(([k]) => known.has(k))
            .map(([k, v]) => storage.setRaw(k, v)),
        );
        await loadAll();
      }
    } else {
      // First login with an empty cloud → seed it from local data.
      await cloudPushAll(await collectLocal());
    }
    return true;
  }, [loadAll, collectLocal]);

  /**
   * Abgleich mit dem angemeldeten Konto. Dieses Gerät ist die Wahrheit, die
   * Cloud die Sicherung (Nutzer-Entscheid: ein iPhone):
   *  · Erstes Mal mit diesem Konto → zusammenführen (`pullOrSeed`).
   *  · Danach wird nie mehr still aus der Cloud zurückgeholt — sonst käme
   *    Gelöschtes wieder. Es wird nur nachgereicht, was die Cloud noch nicht
   *    hat (Änderungen ohne Netz).
   *  · Steht ein „Alle Daten löschen“ für das Konto noch aus, kommt das zuerst.
   */
  const abgleichLaeuft = useRef(false);
  const gleicheAb = useCallback(
    async (userId: string) => {
      if (abgleichLaeuft.current) return;
      abgleichLaeuft.current = true;
      try {
        if ((await cloudLeerenOffen()) === userId) {
          if ((await cloudLeeren()) !== true) return;
          void leereCloudFotos();
        }
        if ((await cloudKonto()) !== userId) {
          if (await pullOrSeed()) await setzeCloudKonto(userId);
          return;
        }
        if (await cloudOffen()) {
          // Vermerk zuerst löschen: ein Fehlschlag beim Hochladen setzt ihn neu.
          await cloudOffenErledigt();
          await cloudPushAll(await collectLocal());
        }
      } finally {
        abgleichLaeuft.current = false;
      }
    },
    [pullOrSeed, collectLocal],
  );

  // Supabase meldet SIGNED_IN nicht nur beim Anmelden, sondern auch bei jedem
  // Zurückkehren in die App; beim Start kommt INITIAL_SESSION. Der Abgleich
  // läuft je Konto einmal pro Seitenleben, danach nur noch das Nachreichen.
  const abgeglichenFuer = useRef<string | null>(null);
  const angemeldetAls = useRef<string | null>(null);
  useEffect(() => {
    if (!cloudConfigured) return;
    let active = true;
    let abmelden: (() => void) | undefined;
    void loadSupabase().then((sb) => {
      if (!sb || !active) return;
      void sb.auth.getSession().then(({ data: { session } }) => {
        if (active) setCloudEmail(session?.user.email ?? null);
      });
      const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
        setCloudEmail(session?.user.email ?? null);
        angemeldetAls.current = session?.user.id ?? null;
        if (!session) abgeglichenFuer.current = null;
        if (
          (event === "SIGNED_IN" || event === "INITIAL_SESSION") &&
          session &&
          abgeglichenFuer.current !== session.user.id
        ) {
          const id = session.user.id;
          abgeglichenFuer.current = id;
          // Nicht im Rückruf selbst: Supabase hält dort noch seine Sperre.
          window.setTimeout(() => void gleicheAb(id), 0);
        }
      });
      abmelden = () => sub.subscription.unsubscribe();
    });
    // Wieder Netz oder zurück in der App: nachreichen, was liegen blieb.
    const nachreichen = () => {
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      if (angemeldetAls.current) void gleicheAb(angemeldetAls.current);
    };
    window.addEventListener("online", nachreichen);
    document.addEventListener("visibilitychange", nachreichen);
    return () => {
      active = false;
      abmelden?.();
      window.removeEventListener("online", nachreichen);
      document.removeEventListener("visibilitychange", nachreichen);
    };
  }, [cloudConfigured, gleicheAb]);

  // Supabase antwortet englisch und technisch. Die drei Fälle, die hier real
  // vorkommen, brauchen einen Klartext MIT Ausweg — besonders das
  // Mail-Limit: der eingebaute Supabase-Mailer erlaubt nur eine Handvoll
  // Mails pro Stunde, und dagegen hilft kein zweiter Klick, sondern nur
  // Warten oder eigenes SMTP.
  const cloudFehler = (msg: string): string => {
    const m = msg.toLowerCase();
    if (m.includes("rate limit") || m.includes("too many requests"))
      return "Mail-Limit erreicht: Supabase verschickt nur wenige Anmelde-Mails pro Stunde. Ohne Mail geht es mit Passwort. Hat dein Konto noch keins, lässt es sich im Supabase-Dashboard setzen (supabase/SETUP.md, Abschnitt E).";
    if (m.includes("invalid") && (m.includes("token") || m.includes("otp")))
      return "Code stimmt nicht oder ist abgelaufen — er gilt nur wenige Minuten.";
    if (m.includes("link") && (m.includes("invalid") || m.includes("expired")))
      return "Der Link ist abgelaufen oder wurde schon benutzt. Fordere eine neue Mail an.";
    if (m.includes("invalid login credentials"))
      return "E-Mail oder Passwort stimmt nicht.";
    if (m.includes("already registered") || m.includes("already been registered"))
      return "Für diese Adresse gibt es schon ein Konto — melde dich oben mit deinem Passwort an.";
    if (m.includes("password should be") || m.includes("password is too short"))
      return "Passwort zu kurz — mindestens 6 Zeichen.";
    if (m.includes("signup") && (m.includes("disabled") || m.includes("not allowed")))
      return "Registrierung ist im Supabase-Projekt abgeschaltet: Authentication → Providers → Email → „Allow new users to sign up“ einschalten.";
    return msg;
  };

  const cloud = useMemo<CloudApi>(() => ({
    configured: cloudConfigured,
    email: cloudEmail,
    busy: cloudBusy,
    signIn: async (email) => {
      const sb = await loadSupabase();
      if (!sb) return { ok: false, error: "Cloud-Sync ist nicht konfiguriert." };
      if (!email.trim()) return { ok: false, error: "Bitte eine E-Mail-Adresse eingeben." };
      setCloudBusy(true);
      try {
        const { error } = await sb.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo:
              typeof window !== "undefined" ? window.location.origin + "/settings" : undefined,
          },
        });
        return error ? { ok: false, error: cloudFehler(error.message) } : { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
      } finally {
        setCloudBusy(false);
      }
    },
    // Nimmt den Code ODER den kopierten Link aus der Mail (`lib/anmeldung.ts`):
    // In der App auf dem Home-Bildschirm öffnet der Link sonst nur Safari.
    verifyCode: async (email, token) => {
      const sb = await loadSupabase();
      if (!sb) return { ok: false, error: "Cloud-Sync ist nicht konfiguriert." };
      const eingabe = leseAnmeldeEingabe(token);
      if (!eingabe)
        return { ok: false, error: "Das ist weder ein Code noch ein Anmelde-Link aus der Mail." };
      if (eingabe.art === "code" && !email.trim())
        return { ok: false, error: "Bitte E-Mail und Code eingeben." };
      setCloudBusy(true);
      try {
        const { error } =
          eingabe.art === "link"
            ? await sb.auth.verifyOtp({ token_hash: eingabe.tokenHash, type: eingabe.typ })
            : await sb.auth.verifyOtp({ email: email.trim(), token: eingabe.code, type: "email" });
        return error ? { ok: false, error: cloudFehler(error.message) } : { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
      } finally {
        setCloudBusy(false);
      }
    },
    signInWithPassword: async (email, password) => {
      const sb = await loadSupabase();
      if (!sb) return { ok: false, error: "Cloud-Sync ist nicht konfiguriert." };
      if (!email.trim() || !password)
        return { ok: false, error: "Bitte E-Mail und Passwort eingeben." };
      setCloudBusy(true);
      try {
        const { error } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        return error ? { ok: false, error: cloudFehler(error.message) } : { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
      } finally {
        setCloudBusy(false);
      }
    },
    // Der Weg AN der Mail vorbei. Der eingebaute Supabase-Mailer lässt nur
    // eine Handvoll Anmelde-Mails pro Stunde durch — wer sein Passwort noch
    // nicht gesetzt hat, hing damit fest. Hier entsteht das Konto direkt aus
    // E-Mail + Passwort; steht „Confirm email“ im Dashboard aus, ist man
    // sofort angemeldet, ganz ohne Mail.
    signUp: async (email, password) => {
      const sb = await loadSupabase();
      if (!sb) return { ok: false, error: "Cloud-Sync ist nicht konfiguriert." };
      if (!email.trim()) return { ok: false, error: "Bitte eine E-Mail-Adresse eingeben." };
      if (password.length < 6) return { ok: false, error: "Mindestens 6 Zeichen." };
      setCloudBusy(true);
      try {
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password });
        if (error) return { ok: false, error: cloudFehler(error.message) };
        // Supabase verrät bei eingeschalteter Bestätigung NICHT, ob es die
        // Adresse schon gibt (Schutz gegen Konten-Abfragen) — es kommt ein
        // Nutzer ohne `identities` zurück. Das ist kein neues Konto.
        if (data.user && data.user.identities?.length === 0)
          return {
            ok: false,
            error: "Für diese Adresse gibt es schon ein Konto — melde dich oben mit deinem Passwort an.",
          };
        return { ok: true, mailNoetig: !data.session };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
      } finally {
        setCloudBusy(false);
      }
    },
    setPassword: async (password) => {
      const sb = await loadSupabase();
      if (!sb) return { ok: false, error: "Cloud-Sync ist nicht konfiguriert." };
      if (password.length < 6) return { ok: false, error: "Mindestens 6 Zeichen." };
      setCloudBusy(true);
      try {
        const { error } = await sb.auth.updateUser({ password });
        return error ? { ok: false, error: error.message } : { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
      } finally {
        setCloudBusy(false);
      }
    },
    signOut: async () => {
      const sb = await loadSupabase();
      if (!sb) return;
      await sb.auth.signOut();
      setCloudEmail(null);
    },
    syncNow: async () => {
      setCloudBusy(true);
      try {
        await cloudOffenErledigt();
        await cloudPushAll(await collectLocal());
        if ((await pullOrSeed()) && angemeldetAls.current)
          await setzeCloudKonto(angemeldetAls.current);
      } finally {
        setCloudBusy(false);
      }
    },
  }), [cloudConfigured, cloudEmail, cloudBusy, collectLocal, pullOrSeed]);

  // Eine reservierte ID aus einem Import darf kein Modell überschreiben.
  const allLib = useMemo(() => {
    const ids = new Set(LIB.map((e) => e.id));
    return [...LIB, ...custom.filter((e) => !ids.has(e.id))];
  }, [custom]);
  // Der aktive Ort ist die Wahrheit für die Geräte (lib/orte.ts). Die flache
  // Liste greift nur im Augenblick, bevor die Orte geladen sind.
  const { nurStudioId, studioHanteln } = settings;
  const studio = useMemo(
    () => nurStudioOrt(gyms, { nurStudioId, studioHanteln }),
    [gyms, nurStudioId, studioHanteln],
  );
  const nurStudio = !!studio;
  const activeGym = useMemo(
    () => studio ?? gyms.find((g) => g.id === settings.activeGymId) ?? gyms[0] ?? null,
    [studio, gyms, settings.activeGymId],
  );
  const weightStep = gewichtsstufe(activeGym, settings);
  const hantelStep = studio?.studioHanteln
    ? gewichtsstufe({ weightStep: studio.weightStep }, settings) : undefined;
  const equip = useMemo<EquipKey[]>(
    () => (activeGym ? activeGym.equip : equipFlat),
    [activeGym, equipFlat],
  );
  // Geräte und Trainingsregeln des heutigen Orts (lib/orte.ts).
  const has = useMemo(
    () => hasFuer(activeGym ?? { equip }),
    [activeGym, equip],
  );

  const lastBackRed =
    log.length > 0 && log[log.length - 1].backTraffic === "red";
  // Schonung greift bei roter Ampel der letzten Einheit ODER wenn der Nutzer
  // sie heute manuell einschaltet — beide Pfade nutzen dieselbe Mechanik.
  const backSafeActive = lastBackRed || backSpareToday;
  const seeDoctor =
    log.length >= 2 &&
    log[log.length - 1].backTraffic === "red" &&
    log[log.length - 2].backTraffic === "red";

  // Eine offene PWA kann mehrere Tage schlafen. Beim Aufwachen, um Mitternacht
  // und am Ende einer bestätigten Entlastung die Zeitfenster neu bestimmen.
  const [zeitpunkt, setZeitpunkt] = useState(Date.now);
  const { lastDeloadDate } = settings;
  useEffect(() => {
    const aktualisieren = () => setZeitpunkt(Date.now());
    const morgen = new Date().setHours(24, 0, 0, 0);
    const ende = Date.parse(lastDeloadDate ?? "") + ENTLASTUNG_TAGE * TAG_MS;
    const jetzt = Date.now();
    const ziel = ende > jetzt ? Math.min(morgen, ende) : morgen;
    const timer = window.setTimeout(aktualisieren, ziel - jetzt + 50);
    const zurueck = () => {
      if (document.visibilityState === "visible") aktualisieren();
    };
    document.addEventListener("visibilitychange", zurueck);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", zurueck);
    };
  }, [zeitpunkt, lastDeloadDate]);
  const phase = useMemo(
    () => phaseState({ lastDeloadDate }, log, new Date(Math.max(zeitpunkt, Date.now()))),
    [lastDeloadDate, log, zeitpunkt],
  );
  const deloadActive = phase.phase === "entlastung";

  const readinessScale = useMemo(
    () =>
      withDeload(
        settings.autoregOn && todayReadiness
          ? scaleFor(band(todayReadiness.score))
          : NEUTRAL_SCALE,
        deloadActive,
      ),
    [settings.autoregOn, todayReadiness, deloadActive],
  );

  const jetzt = useMemo(
    () => new Date(Math.max(zeitpunkt, Date.now())),
    // Neu gespeicherte Einträge müssen im Zeitfenster liegen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [zeitpunkt, log, cardio],
  );
  const { ziel: weekTarget, anzahl: weekCount } = useMemo(() => wochenziel(log, jetzt), [log, jetzt]);
  const wahl = settings.erholungHeute?.tag === todayKey(jetzt) ? settings.erholungHeute.wahl : undefined;
  const erholung = useMemo(
    () => muskelErholung(log, allLib, cardio, wahl, jetzt),
    [log, allLib, cardio, wahl, jetzt],
  );
  const geschont = erholung.schonen;
  const heuteDeaktiviert = useMemo(
    () => geschont.length
      ? [...new Set([...disabledExercises, ...allLib.filter(e => !schontMuskeln(e, geschont)).map(e => e.id)])]
      : disabledExercises,
    [allLib, geschont, disabledExercises],
  );

  // Die Empfehlung IST die heutige Einheit. Vorher stand hier die A/B/C-
  // Vorlage TEMPLATE[nextIndex] — weil neue Einheiten mit dayKey „today“
  // gespeichert werden, war das immer „Ganzkörper A“, und ATLAS sagte „Plan
  // steht: Ganzkörper A“, während eine ganz andere Einheit geplant war.
  const heuteAktuell = useMemo(() => {
    if (!todaySession || todaySession.date !== todayKey(jetzt) || todaySession.completedAt) return null;
    if (studio && todaySession.ort && todaySession.ort.id !== studio.id) return null;
    const basis = studio ? modellPlan(todaySession, studio, disabledExercises) : todaySession;
    return planZumStart(
      schoneMuskeln(basis, allLib, geschont), allLib, has, readinessScale,
      settings.timeBudgetMin, backSafeActive, !phase.due && !phase.returning,
    );
  }, [todaySession, studio, disabledExercises, jetzt, allLib, geschont, has, readinessScale,
    settings.timeBudgetMin, backSafeActive, phase.due, phase.returning]);
  const trainingsLib = useMemo(
    () => availableExercises(allLib, has, disabledExercises),
    [allLib, has, disabledExercises],
  );
  const plateaus = useMemo(() => erkennePlateaus(log, trainingsLib, {
    ort: activeGym, phase, ref: jetzt, disabled: disabledExercises, geschont,
  }), [log, trainingsLib, activeGym, phase, jetzt, disabledExercises, geschont]);
  const recTpl = useMemo<Template>(
    () => ({
      key: "today",
      name: heuteAktuell?.name ?? "Deine Einheit",
      focus: heuteAktuell?.focus ?? "",
      slots: [],
    }),
    [heuteAktuell?.name, heuteAktuell?.focus],
  );
  const recList = useMemo(
    () => heuteAktuell ? resolveDailySession(heuteAktuell, allLib, has) : [],
    [heuteAktuell, allLib, has],
  );
  const estimatedMin = useMemo(
    () => heuteAktuell && recList.length
      ? Math.max(0, estimateSessionMin(recList) - Math.round(supersatzErsparnisSek(heuteAktuell, allLib) / 60))
      : settings.timeBudgetMin,
    [heuteAktuell, allLib, recList, settings.timeBudgetMin],
  );

  const lastDate = log.length ? new Date(log[log.length - 1].date) : null;
  const daysAgo = lastDate
    ? Math.floor((Date.now() - lastDate.getTime()) / TAG_MS)
    : null;

  const muscleVolumes = useMemo(
    () => weeklyMuscleVolume(log, allLib, jetzt),
    [log, allLib, jetzt],
  );

  // ATLAS-Substrat: Ermüdung, Phase und Wochen-Sätze einmal zentral rechnen —
  // vorher taten das mehrere Karten ad hoc mit vollen Log-Scans pro Render.
  const fatigue = useMemo(
    () => fatigueState(log, cardio, jetzt),
    [log, cardio, jetzt],
  );
  const weekSetStats = useMemo(() => weeklySetStats(log, jetzt), [log, jetzt]);

  const coach = useMemo(
    () =>
      coachCards({
        log,
        allLib,
        settings,
        seeDoctor,
        lastBackRed,
        muscleVolumes,
        cardio,
        body,
        phase,
        plateaus,
        geschont,
      }).filter((c) =>
        !dismissed.includes(c.kind + (c.exId ?? "")) &&
        (!nurStudio || (c.action !== "back-reset" && (!c.exId || trainingsLib.some((e) => e.id === c.exId))))),
    [log, allLib, settings, seeDoctor, lastBackRed, muscleVolumes, cardio, body, dismissed, phase, plateaus, geschont, nurStudio, trainingsLib],
  );

  const cardioTip = useMemo(() => cardioAdvice(cardio), [cardio]);

  // ATLAS — die überwachende Trainer-Intelligenz. Bewusst OHNE `entries` in
  // den Deps: kein Recompute pro Tastendruck im laufenden Training. Die
  // eingefrorene Wochen-Mission (storedTargets) speist die Meter, sobald sie
  // geladen ist — sonst generiert trainerState frische Ziele.
  const trainerInput = useMemo<TrainerInput>(
    () => ({
      log,
      allLib: trainingsLib,
      activeGym, exerciseNotes,
      settings: { ...settings, weightStep },
      nurStudio,
      hantelStep,
      cardio,
      muscleVolumes,
      fatigue,
      phase,
      weekSets: weekSetStats,
      seeDoctor,
      lastBackRed,
      backSpareToday,
      todayReadiness,
      cardioLevel: cardioTip.level,
      recTpl,
      recList,
      estimatedMin,
      weekCount,
      weekTarget,
      geschont,
      plateaus,
      daysAgo,
      storedTargets: mission?.targets?.weekKey === weekKeyOf(jetzt) ? mission.targets : undefined,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [log, trainingsLib, activeGym, exerciseNotes, settings, weightStep, nurStudio, hantelStep, cardio, muscleVolumes, fatigue, phase, weekSetStats,
     seeDoctor, lastBackRed, backSpareToday, todayReadiness, cardioTip, recTpl, recList, estimatedMin, weekCount, weekTarget, geschont, plateaus, daysAgo, mission, jetzt],
  );
  const trainer = useMemo<TrainerState>(() => {
    try {
      return trainerState(trainerInput);
    } catch (err) {
      // Letzte Verteidigungslinie: ATLAS degradiert auf den Kaltstart-Zustand
      // (leerer Log = garantiert sicher), statt die ganze App per global-error
      // niederzureißen. Die Sanitizer in loadAll sollten das nie auslösen.
      // eslint-disable-next-line no-console
      console.error("trainerState fehlgeschlagen — ATLAS degradiert:", err);
      return trainerState({ ...trainerInput, log: [], allLib: nurStudio ? trainingsLib : LIB, cardio: [], storedTargets: undefined });
    }
  }, [trainerInput, nurStudio, trainingsLib]);

  // Wochen-Rollover: Montag friert ATLAS neue Ziele ein; die Vorwoche wird
  // reviewt und füttert den Rapport. Guard (weekKey identisch) verhindert
  // jede Schleife; der Zwei-Geräte-Fall heilt sich über denselben Check.
  useEffect(() => {
    if (loading) return;
    // In try/catch: ein Fehler in reviewMission/generateMissionTargets darf als
    // Effekt-Wurf nicht die Root-Boundary (global-error) auslösen.
    try {
      const wk = weekKeyOf(new Date());
      const gleicheWoche = mission?.targets?.weekKey === wk;
      // Eine gespeicherte Mission aus der Zeit des festen Dreier-Ziels
      // einmal anpassen, ohne die laufende Woche als Rückblick zu werten.
      if (gleicheWoche && mission.targets.sessionsTarget === weekTarget && mission.targets.adaptiv) return;
      const lastReview = gleicheWoche ? mission.lastReview : mission ? reviewMission(mission.targets, log, allLib) : undefined;
      const next: StoredMission = {
        version: 1,
        targets: generateMissionTargets({ ...trainerInput, storedTargets: undefined }),
        generatedAt: new Date().toISOString(),
        lastReview,
      };
      setMission(next);
      void storage.setJSON(KEYS.mission, next);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error("Mission-Rollover übersprungen:", err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, mission, log, allLib, weekTarget, zeitpunkt]);

  // Persistenz-Helfer: bewusst OHNE Closure über State (nur setState + storage),
  // dadurch stabil (useCallback []) — Effekte und das memoisierte Context-Value
  // können sie als Deps führen, ohne bei jedem Render neu zu entstehen.
  const saveExerciseVideos = useCallback(async (next: Record<string, string>) => {
    setExerciseVideos(next);
    await storage.setJSON(KEYS.exerciseVideos, next);
  }, []);
  const saveWarmupVideos = useCallback(async (next: Record<string, string>) => {
    setWarmupVideos(next);
    await storage.setJSON(KEYS.warmupVideos, next);
  }, []);
  const saveExerciseNotes = useCallback(async (next: Record<string, string>) => {
    setExerciseNotes(next);
    await storage.setJSON(KEYS.exerciseNotes, next);
  }, []);
  const saveEquip = useCallback(async (next: EquipKey[]) => {
    setEquipFlat(next);
    await storage.setJSON(KEYS.equip, next);
  }, []);
  const saveCustom = useCallback(async (next: Exercise[]) => {
    setCustom(next);
    await storage.setJSON(KEYS.custom, next);
  }, []);
  const saveSettings = useCallback(async (next: AppSettings) => {
    settingsRef.current = next;
    setSettings(next);
    await storage.setJSON(KEYS.settings, next);
  }, []);
  /** Einzelne Einstellungen ändern — der eine Weg für alle Schalter. Baut auf
   *  dem jüngsten Stand auf (`settingsRef`), nie auf dem eines alten Renders. */
  const updateSettings = useCallback(
    (patch: Partial<AppSettings> | ((s: AppSettings) => Partial<AppSettings>)) => {
      const basis = settingsRef.current;
      return saveSettings({ ...basis, ...(typeof patch === "function" ? patch(basis) : patch) });
    },
    [saveSettings],
  );
  const saveGyms = useCallback(async (next: GymProfile[]) => {
    setGyms(next);
    await storage.setJSON(KEYS.gyms, next);
  }, []);
  const saveCardio = useCallback(async (next: CardioSession[]) => {
    setCardio(next);
    await storage.setJSON(KEYS.cardio, next);
  }, []);

  // Das Gerät konnte etwas nicht speichern (Speicher voll): sagen, statt die
  // Änderung beim nächsten Öffnen still fehlen zu lassen. Höchstens einmal je
  // Minute — ein voller Speicher trifft jeden weiteren Schreibvorgang auch.
  useEffect(() => {
    let zuletzt = 0;
    const melde = () => {
      if (Date.now() - zuletzt < 60_000) return;
      zuletzt = Date.now();
      toast(
        "Der Speicher des Geräts ist voll. Änderungen werden gerade nicht gesichert: Daten exportieren und alte Einträge oder Fotos löschen.",
        { kind: "error", duration: 9000 },
      );
    };
    window.addEventListener(SPEICHER_VOLL, melde);
    return () => window.removeEventListener(SPEICHER_VOLL, melde);
  }, []);

  // Sprungtests laden (unkritisch fürs erste Rendern — darf nachladen).
  useEffect(() => {
    void storage.getJSON<JumpEntry[]>(KEYS.jumps, []).then((js) => {
      if (Array.isArray(js))
        setJumps(js.filter((j) => j && typeof j.date === "string" && j.heightCm > 0));
    });
  }, []);

  // Signalton-Lautstärke ins Audio-Modul spiegeln — beep() UND speak() lesen sie,
  // damit WarmupPlayer und JumpCheck ohne eigene Änderung profitieren.
  useEffect(() => {
    setBeepCueVolume(settings.cueVolume ?? 1);
  }, [settings.cueVolume]);

  useEffect(() => {
    setTrainingVibration(settings.countdownVibration !== false);
  }, [settings.countdownVibration]);

  cardioRef.current = cardio;
  hiddenCardioRef.current = hiddenCardio;

  /** Fahrten von Strava holen. Liest Zugänge und Listen über die Refs — die
   *  Antwort kommt nach einem `await`, bis dahin kann sich beides geändert
   *  haben. Darum stabil und auch aus dem Selbstabgleich aufrufbar. */
  const stravaSync = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const t = settingsRef.current.strava;
    if (!t?.refreshToken) return { ok: false, error: "Nicht verbunden." };
    setStravaBusy(true);
    try {
      const j = await stravaPost({
        action: "sync",
        accessToken: t.accessToken,
        refreshToken: t.refreshToken,
        expiresAt: t.expiresAt,
      });
      if (!j.ok) {
        // Strava hat die Anmeldung zurückgewiesen (Zugriff entzogen, Token
        // verfallen): merken, damit die Einstellungen es zeigen.
        if (j.reauth)
          await updateSettings((s) => (s.strava ? { strava: { ...s.strava, reauth: true } } : {}));
        return { ok: false, error: j.error };
      }
      if (j.rides) {
        const versteckt = hiddenCardioRef.current;
        await saveCardio(
          pruneOldImports(
            mergeCardio(cardioRef.current, j.rides.filter((r) => !versteckt.includes(r.id))),
          ),
        );
      }
      // Erneuerte Zugänge sichern (Name bleibt), Zeitpunkt festhalten.
      await updateSettings((s) =>
        s.strava
          ? {
              strava: {
                ...s.strava,
                ...(j.tokens ?? {}),
                athleteName: s.strava.athleteName,
                syncedAt: Date.now(),
                reauth: undefined,
              },
            }
          : {},
      );
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
    } finally {
      setStravaBusy(false);
    }
  }, [saveCardio, updateSettings]);

  // Selbstabgleich: beim Öffnen und beim Zurückkommen, wenn der letzte länger
  // als sechs Stunden her ist. Vorher kamen Fahrten nur nach „Jetzt syncen“
  // an — ATLAS plante also oft ohne die Fahrt vom Vorabend.
  const stravaVersucht = useRef(0);
  useEffect(() => {
    if (loading) return;
    const pruefe = () => {
      const t = settingsRef.current.strava;
      if (!t?.refreshToken || t.reauth) return;
      if (document.visibilityState !== "visible" || navigator.onLine === false) return;
      const jetzt = Date.now();
      if (jetzt - (t.syncedAt ?? 0) < STRAVA_ABSTAND_MS) return;
      // Fehlschläge (kein Netz) nicht bei jedem Entsperren wiederholen.
      if (jetzt - stravaVersucht.current < 15 * 60 * 1000) return;
      stravaVersucht.current = jetzt;
      void stravaSync();
    };
    pruefe();
    document.addEventListener("visibilitychange", pruefe);
    return () => document.removeEventListener("visibilitychange", pruefe);
  }, [loading, stravaSync]);

  const strava = useMemo<StravaApi>(() => ({
    connected: !!settings.strava?.refreshToken,
    athlete: settings.strava?.athleteName ?? null,
    busy: stravaBusy,
    needsReauth: !!settings.strava?.reauth,
    connect: async (code) => {
      setStravaBusy(true);
      try {
        const j = await stravaPost({ action: "exchange", code });
        if (!j.ok || !j.tokens) return { ok: false, error: j.error };
        await updateSettings({ strava: j.tokens });
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Netzwerkfehler" };
      } finally {
        setStravaBusy(false);
      }
      // Gleich abgleichen, damit die Fahrten sofort da sind.
      await stravaSync();
      return { ok: true };
    },
    syncNow: stravaSync,
    disconnect: () => void updateSettings({ strava: undefined }),
  }), [settings.strava, stravaBusy, stravaSync, updateSettings]);

  // Spotify uses OAuth PKCE (no server secret) — the token exchange/refresh and
  // now-playing polling live in the useSpotify hook; the provider only persists
  // the auth (so it syncs to the cloud like every other setting).
  const spotify = useMemo<SpotifyApi>(() => ({
    configured: !!process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID,
    auth: settings.spotify,
    connect: async (auth) => {
      await updateSettings({ spotify: auth });
    },
    disconnect: async () => {
      await updateSettings({ spotify: undefined });
    },
  }), [settings.spotify, updateSettings]);

  // DAS Context-Value — memoisiert, damit ein Provider-Render (z. B. ein
  // Settings-Toggle) nicht jede Konsumenten-Komponente neu rendert. Die
  // Aktions-Closures leben bewusst IN der Factory: sie entstehen nur, wenn
  // sich eine Dep wirklich ändert — Stale-Closures sind damit ausgeschlossen,
  // solange die Dep-Liste vollständig ist (exhaustive-deps wacht darüber).
  const value = useMemo<TrainingContextValue>(() => {
    // Ausgangswert für den nächsten Vorschlag — ohne Entlastungs- und
    // Test-Einheiten (lib/last-perf.ts).
    const lastPerf = (id: string, modell?: ModellKey) => {
      const ex = allLib.find(e => e.id === id);
      const standard = ex && modelleFuer(ex, equip)[0]?.key;
      return lastPerfOf(log, id, activeGym?.name, allLib, activeGym?.id, modell ?? standard,
        !!modell && modell !== standard);
    };
    const lastPerfRelated = (id: string) => lastPerfRelatedOf(log, id, activeGym?.name, allLib, activeGym?.id);

    /** Heutige Einheit setzen + persistieren (KEYS.today, synct mit). */
    const setTodaySession = (s: DailySession | null) => {
      setTodaySessionState(s);
      if (s) void storage.setJSON(KEYS.today, s);
      else void storage.remove(KEYS.today);
    };

    // Attach / replace / clear a user-picked YouTube demo clip for one exercise.
    // Stores the raw URL (the embed is derived at render); rejects anything that
    // doesn't parse as YouTube and clears the entry on empty/invalid input, so the
    // map never holds an un-embeddable URL. Persists + cloud-syncs like every store.
    const setExerciseVideo = (exId: string, url: string | null) => {
      const trimmed = (url ?? "").trim();
      const next = { ...exerciseVideos };
      if (!trimmed || !youtubeEmbedUrl(trimmed)) delete next[exId];
      else next[exId] = trimmed;
      void saveExerciseVideos(next);
    };
    // Dasselbe für Aufwärm-Drills (Aufwärm-Player) — identische Validierung.
    const setWarmupVideo = (drillId: string, url: string | null) => {
      const trimmed = (url ?? "").trim();
      const next = { ...warmupVideos };
      if (!trimmed || !youtubeEmbedUrl(trimmed)) delete next[drillId];
      else next[drillId] = trimmed;
      void saveWarmupVideos(next);
    };
    // Hilfsmittel-/Ausführungs-Notiz je Übung setzen/löschen (z. B. „Unterstützungs-
    // band"). Dauerhaft je Übungs-Id gemerkt und beim Speichern auf die Einheit
    // gestempelt; leer → Eintrag entfernen. Cap gegen Prompt-Aufblähung.
    const setExerciseNote = (exId: string, note: string | null) => {
      const trimmed = (note ?? "").trim().slice(0, 120);
      const next = { ...exerciseNotes };
      if (!trimmed) delete next[exId];
      else next[exId] = trimmed;
      void saveExerciseNotes(next);
    };

    // Orte. Der aktive Ort entscheidet über die Geräte; KEYS.equip spiegelt ihn
    // nur (Export, ältere gecachte App-Stände). Jeder Handler schreibt Settings
    // höchstens EINMAL — zwei Schreiber im selben Handler verlören den ersten.
    const waehleOrt = (id: string) => {
      if (nurStudio) return;
      const g = gyms.find((x) => x.id === id);
      if (!g || settings.activeGymId === id) return;
      void updateSettings({ activeGymId: id });
      void saveEquip([...g.equip]);
    };
    const setNurStudio = (id: string | null) => {
      if (id === null) return void updateSettings({ nurStudioId: null });
      const ort = gyms.find((g) => g.id === id && g.nurLifeFitness);
      if (!ort) return;
      void updateSettings({ activeGymId: id, nurStudioId: id });
      void saveEquip([...ort.equip]);
    };
    const addGym = (name: string, equipPreset?: EquipKey[]): string => {
      const g: GymProfile = {
        id: "gym_" + Date.now().toString(36),
        name: freierOrtsname(name.trim().slice(0, 40) || "Neuer Ort", gyms),
        equip: equipPreset ? [...equipPreset] : [...equip],
        ...(!equipPreset && activeGym?.nurLifeFitness ? { nurLifeFitness: true, nurGeraete: true } : {}),
      };
      void saveGyms([...gyms, g]);
      return g.id;
    };
    const studioEinrichten = (name: string) => {
      const clean = name.trim().slice(0, 40);
      if (!clean || gyms.some((g) => g.id !== ORT_STUDIO_ID && g.name.toLowerCase() === clean.toLowerCase())) return;
      const vorher = gyms.find((g) => g.id === ORT_STUDIO_ID);
      const studio: GymProfile = {
        ...(vorher ? mitOrtsnamen(vorher, clean) : { id: ORT_STUDIO_ID, name: clean }),
        equip: [...STUDIO_EQUIP],
        studioLF1: true, nurLifeFitness: true, nurGeraete: true,
        lifeFitnessWeightStep: LF_GEWICHTSSTUFE,
      };
      void saveGyms(vorher ? gyms.map((g) => g.id === studio.id ? studio : g) : [...gyms, studio]);
      void updateSettings({ activeGymId: studio.id, nurStudioId: studio.id, studioHanteln: true });
      void saveEquip(studio.equip);
    };
    const renameGym = (id: string, name: string) => {
      const clean = name.trim().slice(0, 40);
      if (!clean) return;
      const frei = freierOrtsname(clean, gyms, id);
      void saveGyms(gyms.map((g) => (g.id === id ? mitOrtsnamen(g, frei) : g)));
    };
    const removeGym = (id: string) => {
      if (gyms.length <= 1 || nurStudio) return;
      const next = gyms.filter((g) => g.id !== id);
      void saveGyms(next);
      if (activeGym?.id === id) {
        void updateSettings({ activeGymId: next[0].id });
        void saveEquip([...next[0].equip]);
      }
    };
    const speichereAusstattung = (ort: GymProfile) => {
      void saveGyms(gyms.map((g) => g.id === ort.id ? ort : g));
      if (ort.id === activeGym?.id) void saveEquip(ort.equip);
    };
    const setNurLifeFitness = (id: string, an: boolean) => {
      if (nurStudio && !an) return;
      const ort = gyms.find((g) => g.id === id);
      if (ort) speichereAusstattung(mitLifeFitnessModus(ort, an));
    };
    const ersetzeOrtGeraete = (gymId: string, keys: EquipKey[]) => {
      const ort = gyms.find((g) => g.id === gymId);
      if (!ort) return;
      const equip = cleanEquip(keys, ort.nurLifeFitness);
      if (ort.nurLifeFitness && !equip.length) return;
      if (studio?.id === gymId && !settings.nurStudioId) void updateSettings({ nurStudioId: gymId });
      speichereAusstattung({ ...ort, equip });
    };
    const toggleEquip = (k: EquipKey, gymId?: string) => {
      const target = gyms.find((g) => g.id === (gymId ?? activeGym?.id));
      if (!target) {
        // Nur denkbar, solange noch keine Orte geladen sind.
        void saveEquip(cleanEquip(equipFlat.includes(k) ? equipFlat.filter((x) => x !== k) : [...equipFlat, k]));
        return;
      }
      const next = target.equip.includes(k)
        ? target.equip.filter((x) => x !== k)
        : [...target.equip, k];
      ersetzeOrtGeraete(target.id, next);
    };
    const setOrtGeraete = (keys: readonly EquipKey[], on: boolean, gymId?: string) => {
      const target = gyms.find((g) => g.id === (gymId ?? activeGym?.id));
      if (!target) return;
      const next = on
        ? [...target.equip, ...keys.filter((k) => !target.equip.includes(k))]
        : target.equip.filter((k) => !keys.includes(k));
      ersetzeOrtGeraete(target.id, next);
    };
    const setNurGeraete = (on: boolean, gymId?: string) => {
      const target = gyms.find((g) => g.id === (gymId ?? activeGym?.id));
      if (!target || target.nurLifeFitness) return;
      void saveGyms(
        gyms.map((g) => {
          if (g.id !== target.id) return g;
          const n: GymProfile = { ...g };
          if (on) n.nurGeraete = true;
          else delete n.nurGeraete;
          return n;
        }),
      );
    };
    const setGeraetFoto = (geraet: string, photoId: string | null) => {
      const alt = settingsRef.current.geraetFotos?.[geraet];
      if (alt && alt !== photoId) void deletePhoto(alt);
      void updateSettings((s) => {
        const fotos = { ...(s.geraetFotos ?? {}) };
        if (photoId) fotos[geraet] = photoId;
        else delete fotos[geraet];
        return { geraetFotos: fotos };
      });
    };

    const setWeightStep = (step: number, gymId?: string) => {
      const id = gymId ?? activeGym?.id;
      if (!id) return void updateSettings({ weightStep: step });
      void saveGyms(gyms.map((g) => {
        if (g.id !== id) return g;
        return g.nurLifeFitness ? { ...g, lifeFitnessWeightStep: step } : { ...g, weightStep: step };
      }));
    };
    const setBikeWarmup = (on: boolean) =>
      void updateSettings({ bikeWarmup: on });
    const setBudget = (min: number) =>
      void updateSettings({ timeBudgetMin: min });
    const setKeepAwake = (on: boolean) =>
      void updateSettings({ keepAwake: on });
    const setDuckSpotify = (on: boolean) =>
      void updateSettings({ duckSpotify: on });
    const setAiPlanning = (on: boolean) =>
      void updateSettings({ aiPlanning: on });
    const setAtlasImTraining = (on: boolean) =>
      void updateSettings({ coachLive: on, coachMotivation: on });
    const setVoiceCues = (on: boolean) =>
      void updateSettings({ voiceCues: on });
    const setCueVolume = (v: number) =>
      void updateSettings({ cueVolume: v });
    const setTheme = (t: ThemePref) =>
      void updateSettings({ theme: t });
    const setZoetrope = (on: boolean) =>
      void updateSettings({ zoetrope: on });
    // Greift erst beim nächsten Kaltstart: das Startbild wählt das
    // Pre-Paint-Skript, lange bevor dieser Provider existiert.
    const setSplash = (v: NonNullable<AppSettings["splash"]>) =>
      void updateSettings({ splash: v });
    const setUserName = (name: string) =>
      void updateSettings({ userName: name.trim() || undefined });
    const setAthleteProfile = (patch: Partial<AthleteProfile>) =>
      void updateSettings((s) => ({ athleteProfile: { ...s.athleteProfile, ...patch } }));
    const completeOnboarding = (name?: string, profile?: Partial<AthleteProfile>) =>
      void updateSettings((s) => ({
        onboarded: true,
        userName: name?.trim() ? name.trim() : s.userName,
        athleteProfile: profile ? { ...s.athleteProfile, ...profile } : s.athleteProfile,
      }));

    /** Sprungtest: Sprunghöhe festhalten (7-Tage-Schnitt = Referenz). */
    const addJump = (heightCm: number) => {
      const next = [...jumps, { date: new Date().toISOString(), heightCm }].slice(-60);
      setJumps(next);
      void storage.setJSON(KEYS.jumps, next);
    };

    // Manually logged endurance session (run/interval/ride/…) — the "manual"
    // source seam, deduped by id like Strava imports.
    const addManualCardio = async (entry: Omit<CardioSession, "id" | "source">) => {
      const id = `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      await saveCardio(mergeCardio(cardio, [{ ...entry, id, source: "manual" }]));
    };
    const removeCardio = async (id: string) => {
      await saveCardio(cardio.filter((c) => c.id !== id));
      // Import-Einheiten (nicht-manuell) als Grabstein merken, damit der nächste
      // Sync sie nicht wieder einspielt. Manuelle IDs kommen nie zurück.
      if (!id.startsWith("manual-") && !hiddenCardio.includes(id)) {
        const next = [...hiddenCardio, id];
        setHiddenCardio(next);
        await storage.setJSON(KEYS.hiddenCardio, next);
      }
    };

    const acceptExam = () =>
      void updateSettings({ lastExamDate: new Date().toISOString() });
    const acceptDeload = () => {
      if (phaseState(settings, log).due)
        void updateSettings({ lastDeloadDate: new Date().toISOString() });
    };
    const dismissCard = (card: CoachCard) =>
      setDismissed((d) => [...d, card.kind + (card.exId ?? "")]);

    const addCustom = (data: CustomExerciseInput) => {
      void saveCustom([...custom, buildCustom("custom_" + Date.now(), data)]);
    };
    const toggleExerciseDisabled = (id: string) => {
      const next = disabledExercises.includes(id)
        ? disabledExercises.filter((x) => x !== id)
        : [...disabledExercises, id];
      setDisabledExercises(next);
      void storage.setJSON(KEYS.disabledExercises, next);
    };
    const setzeAusgeblendeteUebungen = (ids: string[]) => {
      setDisabledExercises(ids);
      void storage.setJSON(KEYS.disabledExercises, ids);
    };
    const updateCustom = (id: string, data: CustomExerciseInput) => {
      void saveCustom(custom.map((e) => (e.id === id ? buildCustom(id, data) : e)));
    };
    const removeCustom = (id: string) => {
      void saveCustom(custom.filter((e) => e.id !== id));
      if (exerciseVideos[id]) {
        const next = { ...exerciseVideos };
        delete next[id];
        void saveExerciseVideos(next);
      }
      if (exerciseNotes[id]) {
        const next = { ...exerciseNotes };
        delete next[id];
        void saveExerciseNotes(next);
      }
    };


    /** Den Live-State des Runners als LoggedSession speichern. Items × Item-
     *  Protokoll werden zu Übungs-Snapshots; die Heute-Einheit bekommt ihren
     *  Erledigt-Stempel (in der real trainierten, ggf. umgebauten Fassung). */
    const saveActiveSession = async (
      state: ActiveSessionState,
    ): Promise<SessionSummary | null> => {
      const s = state.session;
      const byId = new Map(allLib.map((e) => [e.id, e]));
      const exercises: SessionExercise[] = [];
      const modellOrt = activeGym && (!s.ort || s.ort.sig === ortSignatur(activeGym, disabledExercises))
        ? activeGym : null;
      for (const it of s.items) {
        const ex = byId.get(it.exerciseId);
        if (!ex) continue;
        const sets = (state.entries[it.id] || [])
          .map((x) => {
            const out: SetEntry = { weight: x.weight, reps: x.reps };
            if (ex.id === "block_c_lauf" && x.streckeM && Number.isSafeInteger(x.streckeM) && x.streckeM > 0)
              out.streckeM = x.streckeM;
            if (x.rir != null) out.rir = x.rir;
            if (x.intensity != null) out.intensity = x.intensity;
            if (!x.warmup && Number.isInteger(x.pauseDavorSek) && (x.pauseDavorSek ?? 0) > 0)
              out.pauseDavorSek = x.pauseDavorSek;
            if (out.pauseDavorSek && x.pauseAtlas) out.pauseAtlas = x.pauseAtlas;
            if (x.warmup) out.warmup = true;
            return out;
          })
          // Only truly filled sets (reps present) — weight-prefilled empty sets
          // are suggestions, not performed work.
          .filter((x) => x.reps !== "" && x.reps != null);
        // An exercise counts only with ≥1 filled WORKING set. Warmups alone are
        // auto-prefilled (reps "5") and used to slip through as ghost sessions,
        // inflating streak/XP and corrupting the next prescription.
        if (!sets.some((x) => !x.warmup)) continue;
        const mapped: SessionExercise = { id: ex.id, name: ex.name, unit: ex.unit, sets };
        const modell = it.modell ? modelleFuer(ex, [it.modell])[0]?.key
          : modellOrt && eindeutigesModell(ex, modellOrt.equip);
        if (modell) mapped.modell = modell;
        const tipps = gespeicherteGewichtTipps(state, it.id);
        if (tipps.length) mapped.gewichtTipps = tipps;
        // Hilfsmittel-Notiz als Snapshot mitschreiben (was an dem Tag galt).
        const exNote = exerciseNotes[ex.id];
        if (exNote) mapped.note = exNote;
        exercises.push(mapped);
      }
      if (!exercises.length) {
        // Nothing real was performed → don't log a session; still clear state.
        void storage.remove(KEYS.active);
        setCheckIn(null);
        setRueckenTag(null);
        return null;
      }
      // Die Einheit zählt für den Tag, an dem sie BEGANN: eine Einheit, die
      // um 23:40 startet und nach Mitternacht endet, gehört zur alten Woche.
      const jetzt = new Date().toISOString();
      const begonnen = new Date(state.startedAt).getTime();
      // Eine liegengebliebene Einheit (älter als 6 h, von der Heute-Seite aus
      // gespeichert) hat keine brauchbare Dauer: „Start bis jetzt“ wären Stunden.
      const liegengeblieben = istLiegengeblieben(state.startedAt);
      const newSession: LoggedSession = {
        date: Number.isFinite(begonnen) ? new Date(begonnen).toISOString() : jetzt,
        dayKey: "today",
        dayName: s.name,
        focus: s.focus,
        exercises,
        estimatedMin: Math.max(0, estimateSessionMin(resolveDailySession(s, allLib, has))
          - Math.round(supersatzErsparnisSek(s, allLib) / 60)),
      };
      if (state.backTraffic) newSession.backTraffic = state.backTraffic;
      const stabi = stabiEintraege(state.rueckenStabi);
      if (stabi.length) newSession.rueckenStabi = stabi;
      const durationMin = liegengeblieben ? null : sessionMinutes(state.startedAt, jetzt);
      if (durationMin != null) {
        newSession.durationMin = durationMin;
        newSession.endedAt = jetzt;
      }
      const noteText = (state.note ?? "").trim();
      if (noteText) newSession.note = noteText;
      if (state.readiness) newSession.readiness = state.readiness;
      if (deloadActive) newSession.isDeload = true;
      if (s.variant === "exam") newSession.isExam = true;
      if (s.variant === "reset") newSession.isBackReset = true;
      // Ort als Namens-Snapshot (wie die Übungs-Notiz): was an dem Tag galt.
      const ortName = s.ort?.name ?? activeGym?.name;
      if (ortName) newSession.ort = ortName;
      const ortId = s.ort?.id ?? activeGym?.id;
      if (ortId) newSession.ortId = ortId;
      // Nach Datum einsortiert: eine nachträglich gespeicherte Einheit von
      // gestern gehört vor die von heute (der Verlauf ist überall aufsteigend).
      const newLog = nachDatum([...log, newSession]);
      // Summary for the completion takeover — computed BEFORE state clears so
      // the celebration can show exactly what this session achieved.
      const lvlBefore = trainingLevel({ log, allLib, settings });
      const lvlAfter = trainingLevel({ log: newLog, allLib, settings });
      const week = weeklySetStats(newLog);
      const core = {
        sets: exercises.reduce((a, ex) => ex.unit === "Min" ? a : a + ex.sets.filter((x) => !x.warmup).length, 0),
        tonnage: sessionVolume(newSession),
        prs: prTimeline(newLog).filter((e) => e.date === newSession.date).length,
        levelBefore: lvlBefore.level,
        levelAfter: lvlAfter.level,
        xpPctFrom: lvlAfter.level > lvlBefore.level ? 0 : lvlBefore.pct,
        xpPctTo: lvlAfter.pct,
        weekSets: week.collected,
        weekTarget: week.target,
      };
      // ATLAS-Debrief: VOR dem Log-Write erzeugen und an die Session hängen —
      // so fließt es in Persistenz + Cloud-Sync und bleibt für immer stabil.
      const debrief = sessionDebrief({
        session: newSession,
        log: newLog,
        allLib,
        summary: core,
        readiness: state.readiness ?? null,
      });
      newSession.debrief = debrief;
      const summary: SessionSummary = { ...core, debrief, gespeichert: newSession };
      if (durationMin != null) summary.durationMin = durationMin;
      setSaving(true);
      const gespeichert = await storage.setJSON(KEYS.log, newLog, { still: true });
      setSaving(false);
      // Nicht gespeichert (Speicher voll): NICHTS wegräumen. Früher verschwand
      // hier die laufende Einheit, obwohl sie nirgends stand.
      if (!gespeichert) throw new Error("Einheit konnte nicht gespeichert werden");
      debriefZiel.current = { basis: protokoll, gespeichert: newLog, einheit: newSession };
      setLog(newLog);
      // Heute-Einheit als erledigt stempeln — die Startseite zeigt dann Ruhe
      // statt eines abgearbeiteten Plans. Nur, wenn die Einheit von heute ist.
      if (s.date === todayKey() && (!studio || passtZumStudio(s, studio, disabledExercises)))
        setTodaySession({ ...s, completedAt: new Date().toISOString() });
      void storage.remove(KEYS.active);
      setCheckIn(null);
      setRueckenTag(null);
      return summary;
    };

    // Beim Abgleich, in einem zweiten Fenster oder während der Texteingabe
    // kann sich der gespeicherte Verlauf unabhängig vom offenen Blatt ändern.
    const standAktuell = async (basis: LoggedSession[]) => {
      const daten = await storage.getJSON<unknown>(KEYS.log, []);
      return JSON.stringify(sanitizeSessions(daten)) === JSON.stringify(basis);
    };

    /** Der Runner startet den Stream mit den Funktionen desselben Renders.
     * Die nachgetragene Einheit kann im Verlauf auch weiter vorn stehen. */
    const amendLastDebrief = async (lines: string[]) => {
      const ziel = debriefZiel.current;
      const clean = lines.map((l) => l.trim()).filter(Boolean).slice(0, 3);
      if (!clean.length || !ziel || ziel.basis !== protokoll ||
          !await standAktuell(ziel.gespeichert) || ziel !== debriefZiel.current) return;
      debriefZiel.current = null;
      const next = ziel.gespeichert.map(s => s === ziel.einheit ? { ...s, debrief: clean } : s);
      if (await storage.setJSON(KEYS.log, next, { lokalErforderlich: true })) setLog(next);
    };

    // Leave an active session WITHOUT saving — clears the persisted live state
    // so a discarded workout isn't silently resumed or logged.
    const discardActive = () => {
      void storage.remove(KEYS.active);
      setCheckIn(null);
      setRueckenTag(null);
    };

    const speichereKorrektur = async (next: LoggedSession[] | null, einheit: LoggedSession) => {
      if (next === protokoll) return true;
      if (cloudBusy || abgleichLaeuft.current) {
        toast("Der Verlauf wird abgeglichen. Bitte gleich noch einmal speichern.");
        return false;
      }
      debriefZiel.current = null;
      if (!next || !await standAktuell(protokoll)) {
        await loadAll();
        toast("Der Verlauf hat sich geändert. Bitte öffne den Eintrag erneut.", { kind: "error" });
        return false;
      }
      // Auch [] schreiben, damit ein Abgleich die letzte Einheit nicht zurückholt.
      if (!await storage.setJSON(KEYS.log, next, { lokalErforderlich: true })) return false;
      setLog(next);
      // Fällt die ganze heutige Einheit weg, wird genau ihr Plan wieder
      // startbar. Korrekturen einzelner Werte ändern den Tagesplan nie.
      if (next.length < protokoll.length && todaySession?.completedAt &&
          einheit.dayKey === "today" && einheit.dayName === todaySession.name &&
          todayKey(new Date(einheit.date)) === todaySession.date &&
          !next.some(s => todayKey(new Date(s.date)) === todaySession.date)) {
        setTodaySession({ ...todaySession, completedAt: undefined });
      }
      // Ein korrigiertes Gewicht ändert die Zahl der Einheiten nicht.
      // Der gespeicherte Wochenrückblick kann trotzdem überholt sein.
      void storage.setJSON(KEYS.rapport, null);
      if (mission?.lastReview && mission.lastReview.weekKey === weekKeyOf(new Date(einheit.date))) {
        const aktuell = { ...mission, lastReview: undefined };
        setMission(aktuell);
        void storage.setJSON(KEYS.mission, aktuell);
      }
      return true;
    };

    const korrigiereSatz = (stelle: VerlaufStelle, neu: SetEntry | null) =>
      speichereKorrektur(korrigiereVerlauf(protokoll, stelle, neu, allLib), stelle.einheit);

    const deleteSession = async (realIdx: number) => {
      const ziel = protokoll[realIdx];
      if (!ziel) return;
      const next = protokoll.filter((_, i) => i !== realIdx);
      await speichereKorrektur(aktualisiereAuswertungen(protokoll, next, realIdx, allLib, true), ziel);
    };

    /** Tauscht den Verlauf gegen die Sicherung (Stand vor der ersten Änderung
     *  des Tages). Der bisherige Verlauf wird dabei selbst zur Sicherung. */
    const holeSicherung = async (): Promise<boolean> => {
      const liste = await storage.tauscheSicherung(KEYS.log);
      if (!liste) return false;
      setLog(nachDatum(sanitizeSessions(liste)));
      return true;
    };

    /** „Alle Daten löschen“: wirklich alles — Verlauf, Körperwerte, Cardio,
     *  eigene Übungen, Orte, Einstellungen, Fotos — auf dem Gerät und in der
     *  Cloud. Danach startet die App wie neu. (Früher: nur der Verlauf, und
     *  der kam aus der Cloud zurück.) */
    const resetAll = async () => {
      const konto = await cloudKonto();
      // Mit Frist: bei „verbunden, aber nichts kommt an“ bliebe das Löschen
      // sonst hängen. Was nicht mehr ankommt, wird unten vorgemerkt.
      const cloudWeg = await Promise.race([
        cloudLeeren(),
        new Promise<false>((r) => window.setTimeout(() => r(false), 8000)),
      ]);
      if (cloudWeg === true) void leereCloudFotos();
      await leereFotos();
      await storage.leereAlles();
      // Die Cloud ließ sich nicht leeren (kein Netz): für dieses Konto
      // vormerken. Bis es nachgeholt ist, wird von dort nichts zurückgeholt.
      if (cloudWeg !== true && konto && cloudEmail) await merkeCloudLeeren(konto);
      window.location.replace("/");
    };

    const addBodyMetric = async (m: BodyMetric) => {
      const next = [...body, m].sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      );
      if (!await storage.setJSON(KEYS.body, next, { lokalErforderlich: true })) throw new Error("Speicher voll");
      setBody(next);
    };
    const deleteBodyMetric = async (idx: number) => {
      const target = body[idx];
      const next = body.filter((_, i) => i !== idx);
      if (!await storage.setJSON(KEYS.body, next, { lokalErforderlich: true })) throw new Error("Speicher voll");
      setBody(next);
      if (target?.photoId && !next.some(m => m.photoId === target.photoId)) void deletePhoto(target.photoId);
    };

    const exportData = async (): Promise<ExportEnvelope> => ({
      schemaVersion: 4,
      exportedAt: new Date().toISOString(),
      log,
      equip,
      custom,
      body,
      cardio,
      gyms,
      exerciseVideos,
      exerciseNotes,
      warmupVideos,
      settings: ohneZugaenge(settings),
      disabledExercises,
      hiddenCardio,
      jumps,
      mission,
      chat: pruefeChat(await storage.getJSON<unknown>(KEYS.chat, [])),
    });

    const importData = async (
      raw: unknown,
      modus: ImportModus = "ergaenzen",
    ): Promise<boolean> => {
      if (!raw || typeof raw !== "object") return false;
      const d = raw as Record<string, unknown>;
      if (!Array.isArray(d.log)) return false;
      const dazu = modus === "ergaenzen";
      // Sanitizer statt roher Cast — dieselbe Härtung wie loadAll (eine Wahrheit).
      // Ein fehlendes Feld behält den aktuellen State (Teil-Backup löscht nichts).
      const dLog = sanitizeSessions(d.log);
      const nextLog = nachDatum(dazu ? ergaenze(log, dLog, (x) => x.date) : dLog);
      const nextEquipRaw =
        !dazu && Array.isArray(d.equip) ? (d.equip as EquipKey[]) : equip;
      const dCustom = d.custom !== undefined ? sanitizeCustom(d.custom) : null;
      const nextCustom = dCustom ? (dazu ? ergaenze(custom, dCustom, (x) => x.id) : dCustom) : custom;
      const dBody = d.body !== undefined ? sanitizeBody(d.body) : null;
      const nextBody = dBody
        ? nachDatum(dazu ? ergaenze(body, dBody, (x) => x.date) : dBody)
        : body;
      const dCardio = d.cardio !== undefined ? sanitizeCardio(d.cardio) : null;
      // mergeCardio: der zweite gewinnt bei gleicher Kennung — also das Gerät.
      const nextCardio = dCardio ? (dazu ? mergeCardio(dCardio, cardio) : dCardio) : cardio;
      const dGyms = d.gyms !== undefined ? sanitizeGyms(d.gyms) : null;
      const nextGymsRaw = dGyms ? (dazu ? ergaenze(gyms, dGyms, (x) => x.id) : dGyms) : gyms;
      const dVideos = d.exerciseVideos !== undefined ? sanitizeVideoMap(d.exerciseVideos) : null;
      const nextExerciseVideos = dVideos
        ? dazu
          ? { ...dVideos, ...exerciseVideos }
          : dVideos
        : exerciseVideos;
      const dWarm = d.warmupVideos !== undefined ? sanitizeVideoMap(d.warmupVideos) : null;
      const nextWarmupVideos = dWarm ? (dazu ? { ...dWarm, ...warmupVideos } : dWarm) : warmupVideos;
      const dNotes = d.exerciseNotes !== undefined ? sanitizeStringMap(d.exerciseNotes) : null;
      const nextExerciseNotes = dNotes
        ? dazu
          ? { ...dNotes, ...exerciseNotes }
          : dNotes
        : exerciseNotes;
      // Einstellungen: beim Ergänzen bleiben die des Geräts. Beim Ersetzen
      // kommen die der Datei — die Zugänge zu Strava und Spotify aber immer
      // vom Gerät (alte Dateien enthielten sie noch, und die sind verfallen).
      const jetzige = settingsRef.current;
      const nextSettingsRaw: AppSettings =
        !dazu && d.settings && typeof d.settings === "object" && !Array.isArray(d.settings)
          ? {
              ...DEFAULT_SETTINGS,
              ...ohneZugaenge(d.settings as AppSettings),
              strava: jetzige.strava,
              spotify: jetzige.spotify,
            }
          : jetzige;
      const dAus = d.disabledExercises !== undefined ? nurTexte(d.disabledExercises) : null;
      const nextDisabled = dAus ? (dazu ? vereinige(disabledExercises, dAus) : dAus) : disabledExercises;
      const dVersteckt = d.hiddenCardio !== undefined ? nurTexte(d.hiddenCardio) : null;
      const nextHidden = dVersteckt
        ? dazu
          ? vereinige(hiddenCardio, dVersteckt)
          : dVersteckt
        : hiddenCardio;
      const dSpruenge = d.jumps !== undefined ? pruefeSpruenge(d.jumps) : null;
      const nextJumps = dSpruenge
        ? nachDatum(dazu ? ergaenze(jumps, dSpruenge, (x) => x.date) : dSpruenge).slice(-60)
        : jumps;
      const dMission =
        d.mission && typeof d.mission === "object" && (d.mission as StoredMission).targets &&
        typeof (d.mission as StoredMission).targets === "object"
          ? (d.mission as StoredMission)
          : null;
      const nextMission = dazu ? (mission ?? dMission) : (dMission ?? mission);
      const dChat = d.chat !== undefined ? pruefeChat(d.chat) : null;
      const jetzigerChat = pruefeChat(await storage.getJSON<unknown>(KEYS.chat, []));
      const nextChat = dChat ? (dazu && jetzigerChat.length ? jetzigerChat : dChat) : jetzigerChat;
      // Dieselbe Orte-Heilung wie beim Laden: ein Backup ohne Orte oder mit
      // verwaister `activeGymId` darf keinen ortlosen Zustand hinterlassen.
      const orte = ensureOrte(nextGymsRaw, nextEquipRaw, nextSettingsRaw);
      const nextGyms = orte.gyms;
      const nextSettings = orte.settings;
      const nextEquip =
        nextGyms.find((g) => g.id === nextSettings.activeGymId)?.equip ?? nextEquipRaw;
      // Den bisherigen Stand festhalten, BEVOR etwas überschrieben wird — auch
      // wenn heute schon eine Sicherung entstand. So lässt sich ein falsch
      // eingespieltes Backup in den Einstellungen zurücknehmen.
      await storage.sichereJetzt(KEYS.log);
      await storage.sichereJetzt(KEYS.body);
      setLog(nextLog);
      setEquipFlat(nextEquip);
      setCustom(nextCustom);
      setBody(nextBody);
      setCardio(nextCardio);
      setGyms(nextGyms);
      setExerciseVideos(nextExerciseVideos);
      setWarmupVideos(nextWarmupVideos);
      setExerciseNotes(nextExerciseNotes);
      setDisabledExercises(nextDisabled);
      setHiddenCardio(nextHidden);
      setJumps(nextJumps);
      setMission(nextMission);
      const still = { still: true };
      const ergebnisse = await Promise.all([
        storage.setJSON(KEYS.log, nextLog, still),
        storage.setJSON(KEYS.equip, nextEquip, still),
        storage.setJSON(KEYS.custom, nextCustom, still),
        storage.setJSON(KEYS.body, nextBody, still),
        storage.setJSON(KEYS.cardio, nextCardio, still),
        storage.setJSON(KEYS.gyms, nextGyms, still),
        storage.setJSON(KEYS.exerciseVideos, nextExerciseVideos, still),
        storage.setJSON(KEYS.warmupVideos, nextWarmupVideos, still),
        storage.setJSON(KEYS.exerciseNotes, nextExerciseNotes, still),
        storage.setJSON(KEYS.disabledExercises, nextDisabled, still),
        storage.setJSON(KEYS.hiddenCardio, nextHidden, still),
        storage.setJSON(KEYS.jumps, nextJumps, still),
        storage.setJSON(KEYS.chat, nextChat, still),
        nextMission ? storage.setJSON(KEYS.mission, nextMission, still) : Promise.resolve(true),
        saveSettings(nextSettings).then(() => true),
      ]);
      return ergebnisse.every(Boolean);
    };

    return {
      log,
      equip,
      exerciseVideos,
      warmupVideos,
      exerciseNotes,
      body,
      loading,
      saving,
      allLib,
      has,
      settings,
      todayReadiness,
      readinessScale,
      muscleVolumes,
      coach,
      cardioAdvice: cardioTip,
      phase,
      deloadActive,
      trainer,
      mission,
      weekCount,
      weekTarget,
      erholung,
      geschont,
      heuteDeaktiviert,
      plateaus,
      setErholungsWahl: (wahl) => void updateSettings({ erholungHeute: { tag: todayKey(), wahl } }),
      daysAgo,
      lastBackRed,
      backSpareToday,
      setBackSpareToday: (an) => setRueckenTag(an ? todayKey() : null),
      rueckenHeute,
      meldeRuecken: async (gestern, wert) => {
        const next = beantworteMorgen(protokoll, gestern, wert);
        const i = next?.findIndex((s, j) => s !== protokoll[j]) ?? -1;
        if (!next || i < 0) return false;
        return speichereKorrektur(next, protokoll[i]);
      },
      backSafeActive,
      lastPerf,
      lastPerfRelated,
      toggleEquip,
      setOrtGeraete,
      ersetzeOrtGeraete,
      setNurGeraete,
      setNurLifeFitness,
      setGeraetFoto,
      setGeraetewerte: (schluessel, werte) => void updateSettings(s => {
        const geraetewerte = { ...s.geraetewerte };
        if (werte) geraetewerte[schluessel] = werte;
        else delete geraetewerte[schluessel];
        return { geraetewerte };
      }),
      addCustom,
      updateCustom,
      removeCustom,
      disabledExercises,
      toggleExerciseDisabled,
      setzeAusgeblendeteUebungen,
      setExerciseVideo,
      setWarmupVideo,
      setExerciseNote,
      gyms,
      activeGym,
      nurStudio,
      setNurStudio,
      setStudioHanteln: (an) => void updateSettings({ studioHanteln: an }),
      waehleOrt,
      addGym,
      renameGym,
      studioEinrichten,
      removeGym,
      saveActiveSession,
      amendLastDebrief,
      discardActive,
      korrigiereSatz,
      deleteSession,
      resetAll,
      setBudget,
      setVoiceCues,
      setCueVolume,
      setCountdownOption: (feld, an) => void updateSettings({ [feld]: an }),
      setTechnikVorlesen: an => void updateSettings({ technikVorlesen: an }),
      setTempoSignal: an => void updateSettings({ tempoSignal: an }),
      setBewegungstempo: (id, tempo) => void updateSettings(s => {
        const bewegungstempo = { ...s.bewegungstempo };
        if (tempo) bewegungstempo[id] = tempo;
        else delete bewegungstempo[id];
        return { bewegungstempo };
      }),
      setKraftziele: (kraftziele) => void updateSettings({ kraftziele }),
      setTheme,
      setZoetrope,
      setSplash,
      weightStep,
      hantelStep,
      setHantelStep: (step) => {
        if (studio) void saveGyms(gyms.map((g) => g.id === studio.id ? { ...g, weightStep: step } : g));
      },
      setWeightStep,
      setBikeWarmup,
      setKeepAwake,
      setDuckSpotify,
      setAiPlanning,
      setAtlasImTraining,
      todaySession,
      setTodaySession,
      jumps,
      addJump,
      setUserName,
      setAthleteProfile,
      completeOnboarding,
      setReadiness: (wert) => setCheckIn({ tag: todayKey(), wert }),
      acceptDeload,
      acceptExam,
      dismissCard,
      addBodyMetric,
      deleteBodyMetric,
      exportData,
      importData,
      holeSicherung,
      cardio,
      addManualCardio,
      removeCardio,
      strava,
      spotify,
      cloud,
    };
  }, [
    log,
    protokoll,
    loadAll,
    cloudBusy,
    equip,
    custom,
    exerciseVideos,
    warmupVideos,
    exerciseNotes,
    body,
    loading,
    saving,
    allLib,
    has,
    settings,
    todayReadiness,
    readinessScale,
    muscleVolumes,
    coach,
    cardioTip,
    phase,
    trainer,
    mission,
    weekCount,
    weekTarget,
    erholung,
    geschont,
    heuteDeaktiviert,
    plateaus,
    daysAgo,
    lastBackRed,
    rueckenHeute,
    backSpareToday,
    backSafeActive,
    deloadActive,
    gyms,
    activeGym,
    studio,
    nurStudio,
    weightStep,
    hantelStep,
    equipFlat,
    todaySession,
    jumps,
    cardio,
    hiddenCardio,
    disabledExercises,
    saveEquip,
    saveCustom,
    saveSettings,
    updateSettings,
    cloudEmail,
    saveGyms,
    saveCardio,
    saveExerciseVideos,
    saveWarmupVideos,
    saveExerciseNotes,
    strava,
    spotify,
    cloud,
  ]);

  return (
    <TrainingContext.Provider value={value}>{children}</TrainingContext.Provider>
  );
}

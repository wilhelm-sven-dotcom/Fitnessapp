/* Central domain types for the training app. */

export type Unit = "Wdh" | "Sek" | "Min";

export type Pattern =
  | "squat"
  | "lunge"
  | "hinge"
  | "hpush"
  | "vpush"
  | "hpull"
  | "vpull"
  | "arm"
  | "lateral"
  | "core"
  | "calf"
  | "cardio";

/** Konkretes Katalogmodell. Nur bekannte IDs überstehen cleanEquip. */
export type ModellKey = `lf:${string}`;

export type EquipKey =
  | ModellKey
  | "db"
  | "kb"
  | "bar"
  | "pullup"
  | "rings"
  | "bands"
  | "box"
  | "bench"
  | "cable"
  /** Alt: ein Sammelschalter für alle Maschinen. Wird beim Laden zu den
   *  Einzelgeräten (`m_*`) aufgelöst; in eigenen Übungen heißt `machine`
   *  „irgendeine Maschine“. */
  | "machine"
  | "m_beinpresse"
  | "m_hacksquat"
  | "m_beinstrecker"
  | "m_beinbeuger"
  | "m_rueckenstrecker"
  | "m_brustpresse"
  | "m_butterfly"
  | "m_schulterpresse"
  | "m_rudern"
  | "m_waden"
  | "bike";

export type TrafficLight = "green" | "yellow" | "red";

export type Muscle =
  | "chest"
  | "back"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "quads"
  | "adductors"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "forearms"
  | "core";

export interface Exercise {
  id: string;
  name: string;
  pattern: Pattern;
  tag: string;
  /** Requirement tokens: none | weight | EquipKey (Alt-Tokens dumbbell/kettlebell = db/kb). */
  req: string[];
  weighted: boolean;
  sets: number;
  repLow: number;
  repHigh: number;
  unit: Unit;
  cue: string;
  steps: string[];
  back: string;
  easier: string;
  /** Hinge/flexion exercise to treat carefully when the lower back is irritated. */
  backCaution?: boolean;
  /** Dedicated lower-back stabilizer — prioritized in the core slot after a red back signal. */
  backStabilizer?: boolean;
  /** Primary muscle (optional; otherwise derived from pattern/tag by muscleOf). */
  muscle?: Muscle;
  /** Secondary muscle — counts as half a set toward weekly volume. */
  muscleSecondary?: Muscle;
  /** User-defined exercise (created in settings). */
  custom?: boolean;
  /** Optional real demonstration clip (looping, muted) shown in the guide. */
  videoUrl?: string;
}

export interface Template {
  key: string;
  name: string;
  focus: string;
  slots: Pattern[];
}

/** Ein Trainingsort mit seinen Geräten — z. B. Zuhause, Studio, Reise.
 *  Die Oberfläche sagt „Ort“, der Code bleibt bei GymProfile. */
export interface GymProfile {
  id: string;
  name: string;
  /** Namensverlauf für ältere Einheiten, die noch keine Orts-ID haben. */
  fruehereNamen?: string[];
  equip: EquipKey[];
  /** Die persönliche Studio-Vorlage wurde bereits einmal übernommen. */
  studioLF1?: boolean;
  /** Nur die ausgewählten Life-Fitness-Modelle nutzen. false ist eine bewusste Abwahl. */
  nurLifeFitness?: boolean;
  /** Effektives Studio-Profil, die gespeicherte LF-Modellauswahl bleibt unabhängig. */
  studioHanteln?: boolean;
  /** Hier wird nur an Geräten trainiert (Maschinen + Kabelzug): Planung,
   *  Tauschen und Katalog lassen freie Gewichte und Körpergewicht weg. */
  nurGeraete?: boolean;
  /** Gewichtsstufe am Ort in kg, sonst gilt die allgemeine Einstellung. */
  weightStep?: number;
  /** Eigene Stufe im Modus „Nur Life Fitness“, unabhängig von freien Gewichten. */
  lifeFitnessWeightStep?: number;
}

export interface EquipItem {
  key: EquipKey;
  label: string;
}

/**
 * A single set. Persisted shape — `weight`/`reps` stay strings to mirror the
 * inputs and keep the "filled" sentinel (`reps !== "" && reps != null`) intact.
 * `rir`, `intensity` and `warmup` are optional, so logs saved before these
 * features load unchanged.
 */
export interface SetEntry {
  /** Reihenfolge der Arbeitssätze im laufenden Training, auch nach Umstellen. */
  erfasstAm?: number;
  /** Optionale Strecke eines Laufbandblocks, in Metern. */
  streckeM?: number;
  weight: string;
  reps: string;
  /** Reps in reserve, 0..4 — weighted / rep-based exercises. */
  rir?: number;
  /** Felt intensity, 1..5 — timed (hold) exercises, replaces RIR. */
  intensity?: number;
  /** Warm-up set — excluded from progression, volume and PR detection. */
  warmup?: boolean;
  /** Vor diesem Satz gemessen, vom Eintrag des vorigen Satzes bis zum
   *  Antippen von „Pause beenden“. Ohne bestätigte Pause fehlt der Wert. */
  pauseDavorSek?: number;
  pauseAtlas?: { basis: number; plus: 15 | 30 };
}

export interface SessionExercise {
  gewichtTipps?: GewichtsTipp[];
  id: string;
  name: string;
  unit: Unit;
  sets: SetEntry[];
  /** Einziges passendes Modell laut Studioauswahl, sofern eindeutig. */
  modell?: ModellKey;
  /** Hilfsmittel-/Ausführungs-Notiz (z. B. „Unterstützungsband") — Snapshot des
   *  Werts aus `exerciseNotes` beim Speichern, damit History + Coach sehen, was
   *  an dem Tag galt. */
  note?: string;
}

/** Freiwilliger Abschluss auf der Matte, separat von den Arbeitssätzen. */
export interface StabiEintrag {
  id: "birddog" | "deadbug";
  proSeite: number;
}

export type GewichtsTipp = {
  satz: number; von: number; wdh: number; reserve?: number;
  auf: number; min: number; max: number;
};

export interface LoggedSession {
  rueckenDanach?: { tag: string; wert: TrafficLight | "ausgelassen" };
  rueckenStabi?: StabiEintrag[];
  date: string; // ISO
  dayKey: string;
  dayName: string;
  focus: string;
  exercises: SessionExercise[];
  /** Lower-back check after the session (traffic light). */
  backTraffic?: TrafficLight;
  /** Free-text note ("Wie war's?"). */
  note?: string;
  /** Estimated session length at start (minutes). */
  estimatedMin?: number;
  /** Tatsächliche Dauer in Minuten (Speichern − Start, 1–360). Ältere
   *  Einheiten haben keine — Anzeigen lassen den Wert dann einfach weg. */
  durationMin?: number;
  /** Tatsächliches Ende für die freiwillige Übergabe an Health. */
  endedAt?: string;
  /** Marked as a deload session (reduced load/volume). */
  isDeload?: boolean;
  /** Session was the guided max-strength test day („Die Prüfung"). */
  isExam?: boolean;
  /** Gewichtsfreie Stabi-Einheit („Rücken-Reset"). */
  isBackReset?: boolean;
  /** Pre-session readiness check. */
  readiness?: Readiness;
  /** ATLAS-Debrief: three verdict lines, generated at save time (stable). */
  debrief?: string[];
  /** Trainingsort beim Speichern (Namens-Snapshot, z. B. „Studio“). */
  ort?: string;
  /** Stabile Orts-ID für Leistungsvergleiche auch nach einer Umbenennung. */
  ortId?: string;
}

export interface BodyMetric {
  date: string; // ISO
  weightKg?: number;
  waistCm?: number;
  /** Progress photo — blob in IndexedDB (and Supabase Storage when synced). */
  photoId?: string;
  /** Vom Nutzer gewählte Perspektive. Bei älteren Bildern unbekannt. */
  photoView?: "front" | "left" | "right" | "back";
}

export interface Readiness {
  sleep: 1 | 2 | 3;
  energy: 1 | 2 | 3;
  back: 1 | 2 | 3;
  /** Allgemeiner Muskelkater im Check-in. 0 = keiner, 1 = leicht, 2 = stark. */
  soreness?: 0 | 1 | 2;
  score: number; // 0..1
}

export type Experience = "anfänger" | "fortgeschritten" | "erfahren";
export type TrainingGoal = "aufbau" | "optik" | "kraft";
export type InjuryArea = "rücken" | "knie" | "schulter" | "ellbogen" | "handgelenk";

/**
 * Editable athlete profile — replaces the formerly hardcoded persona ("Sven",
 * 1,93 m, 90 kg, …). Drives the coach/builder prompts and the engine; empty
 * fields fall back to sensible defaults in `effectiveProfile` (lib/athlete.ts).
 */
export interface AthleteProfile {
  sex?: "m" | "w" | "divers";
  age?: number;
  heightCm?: number;
  bodyweightKg?: number;
  experience?: Experience;
  goals?: TrainingGoal[];
  /** Bis zu zwei bevorzugte Muskelgruppen. Leer bedeutet ausgewogene Planung. */
  fokusMuskeln?: Muscle[];
  injuries?: InjuryArea[];
}

/** @deprecated Icon-Designer wurde mit „Platte 311" entfernt (EIN Icon).
 *  Typ + Felder bleiben, damit merge.ts alte Cloud-/Backup-Daten weiter
 *  konsolidieren kann und Alt-Settings beim Laden nicht brechen. */
export type IconGlyph = "chevron" | "dumbbell" | "letter";
/** @deprecated Siehe IconGlyph — nur noch für Alt-Daten/merge.ts. */
export interface IconConfig {
  kind: "preset" | "image";
  /** Background hex (preset). */
  bg: string;
  glyph: IconGlyph;
  /** Glyph/symbol color; undefined = auto (contrast with bg). */
  ink?: string;
  /** 1–2 chars when glyph = "letter". */
  letter?: string;
  /** photo-store id of the uploaded image when kind = "image". */
  imageId?: string;
}

/** Ein persönliches Arbeitsgewicht pro Übung und Trainingsort. */
export interface Kraftziel {
  ortId: string;
  exId: string;
  kg: number;
  wdh: number;
}

export interface AppSettings {
  kraftziele?: Kraftziel[];
  /** Target session length in minutes. */
  timeBudgetMin: number;
  /** Master switch for daily readiness autoregulation. */
  autoregOn: boolean;
  /** ISO date of the last accepted deload week. */
  lastDeloadDate?: string;
  /** Nur die Entscheidung für diesen lokalen Tag. Die Schätzung entsteht immer neu. */
  erholungHeute?: { tag: string; wahl: Partial<Record<Muscle, "schonen" | "bereit">> };
  /** ISO date of the last completed ATLAS test week („Die Prüfung"). */
  lastExamDate?: string;
  /** Speak rest-timer countdown and PR cues aloud (Gym-Modus, hands-free). */
  voiceCues?: boolean;
  technikVorlesen?: boolean;
  tempoSignal?: boolean;
  bewegungstempo?: Record<string, { hin: number; zurueck: number }>;
  /** Lautstärke der Signaltöne (Countdown/Ende) als Multiplikator 0–3;
   *  1 = Standard. Lauter stellen, wenn nebenbei Musik läuft. Default 1. */
  cueVolume?: number;
  /** Optionaler Endton als Medienclip, falls das iPhone Web Audio stummschaltet. */
  medienSchluss?: boolean;
  /** Die letzten drei Sekunden und das Ende auf unterstützten Geräten fühlen. */
  countdownVibration?: boolean;
  /** Darstellung: „Archiv" (light, Default) · „Atelier" (dark) · Auto. */
  theme?: "dark" | "light" | "system";
  /** Zoetrop-Animationen der Phasenfiguren (Default an). */
  zoetrope?: boolean;
  /** Startbild beim Öffnen: v3 („311") ist die Vorgabe, v1/v2 die beiden
   *  anderen Choreografien, „zufall" würfelt je Start, „aus" überspringt es.
   *  Gelesen vom Pre-Paint-Skript in app/layout.tsx. */
  splash?: "zufall" | "v1" | "v2" | "v3" | "aus";
  /** Einmal-Migration gelaufen: alter Dunkel-Default wurde auf Hell gehoben. */
  themeMigratedM72?: boolean;
  /** @deprecated Alt-Akzent des früheren Icon-Designers — nur Alt-Daten. */
  accentColor?: string;
  /** @deprecated Eigenes App-Icon (Designer entfernt) — nur Alt-Daten. */
  icon?: IconConfig;
  /** @deprecated App-weiter Akzent-Override (entfernt) — nur Alt-Daten. */
  accentOverride?: string;
  /** Display name for the personalized greeting ("Guten Abend, Sven"). */
  userName?: string;
  /** Set once the first-run welcome screen has been completed. */
  onboarded?: boolean;
  /** Aktiver Trainingsort (GymProfile-Id) — „wo trainierst du heute?“. Seine
   *  Geräte SIND die Geräteliste der App (lib/orte.ts). */
  activeGymId?: string;
  /** Ausschließlich hier trainieren. Ohne Eintrag gilt die persönliche
   * Studiovorlage, null gibt die Wahl zwischen den Orten wieder frei. */
  nurStudioId?: string | null;
  /** Im Studiomodus zusätzlich Kurz- und Langhanteln mit Bank zulassen. */
  studioHanteln?: boolean;
  /** Einmal-Migration gelaufen: Orte „Zuhause“/„Studio“ angelegt (lib/orte.ts).
   *  Danach kommt ein gelöschtes Studio nicht wieder. */
  orteM1?: boolean;
  /** Einmal-Migration: Sammelschalter „Kraftgeräte“ → Einzelgeräte, Studio
   *  „nur an Geräten“ (lib/orte.ts). */
  geraeteM1?: boolean;
  /** Eigene Fotos der Geräte (Geräte-Key → photo-store-Id). */
  geraetFotos?: Partial<Record<string, string>>;
  /** Persönliche Einstellungen je Ort, Life-Fitness-Modell und Bewegung. */
  geraetewerte?: Record<string, Partial<Record<"sitz" | "lehne" | "griff" | "radius" | "notiz", string>>>;
  /** Smallest available weight increment — suggestions snap to it (default 2.5). */
  weightStep?: number;
  /** Warm up with an easy bike spin before every session. */
  bikeWarmup?: boolean;
  /** Show short motivational coach lines between sets during a workout (default on). */
  coachMotivation?: boolean;
  /** Keep the screen awake while a session is running (Screen Wake Lock, default on). */
  keepAwake?: boolean;
  /** Spotify nur auf Wunsch beim Countdown kurz leiser. Braucht Premium und ein aktives Gerät. */
  duckSpotify?: boolean;
  /** ATLAS plant die Woche per Claude-KI (default an; greift nur mit Server-Key). */
  aiPlanning?: boolean;
  /** Die Ringecke: ATLAS-Ansagen in der Satzpause (default an; braucht Server-Key). */
  coachLive?: boolean;
  /** Einmal-Migration gelaufen: Langhantel-Nutzer haben die Hantelbank erhalten. */
  benchMigrated?: boolean;
  /** Strava connection (official OAuth). Tokens only — refreshed server-side. */
  strava?: {
    accessToken: string;
    refreshToken: string;
    /** Unix seconds when the access token expires. */
    expiresAt: number;
    athleteName?: string;
    /** Letzter gelungener Abgleich (Epoch-Millisekunden). */
    syncedAt?: number;
    /** Strava hat die Anmeldung zurückgewiesen: neu verbinden. */
    reauth?: boolean;
  };
  /** Spotify connection (OAuth PKCE, public client — no server secret). */
  spotify?: {
    accessToken: string;
    refreshToken: string;
    /** Unix seconds when the access token expires. */
    expiresAt: number;
    displayName?: string;
  };
  /** Editable athlete profile (replaces the hardcoded persona). */
  athleteProfile?: AthleteProfile;
}

/** A cardio session (e.g. a Strava ride) — separate from strength `LoggedSession`. */
export interface CardioSession {
  id: string;
  /** "peloton" kept for any data synced before the switch to Strava. */
  source: "peloton" | "strava" | "manual";
  /** Activity kind — drives the endurance hub grouping/icons and the coach. */
  sport?: "run" | "ride" | "interval" | "row" | "walk" | "other";
  date: string; // ISO
  durationSec: number;
  kj?: number;
  calories?: number;
  distance?: number;
  avgHr?: number;
  title?: string;
  intensity?: "easy" | "moderate" | "hard";
}

/** Most recent performance of one exercise, used to derive the next prescription. */
export interface LastPerf {
  sets: SetEntry[];
  date: string;
  /** Hilfsmittel-/Ausführungs-Notiz der Einheit (Snapshot aus SessionExercise.note). */
  note?: string;
}

/**
 * Letzte Leistung einer VERWANDTEN Übung (gleiches Muster, gleicher
 * Hauptmuskel) — der Ersatz für „Erstes Mal“, wenn die Komposition auf eine
 * andere, gleichwertige Übung rotiert hat.
 *
 * Bewusst ein eigener Typ und NICHT `LastPerf`: dieser Wert ist reine
 * Anzeige. Er darf die Gewichtsempfehlung (`presc()`) nicht speisen — 120 kg
 * von der Beinpresse als Vorschlag für die Kniebeuge wäre gefährlich.
 */
export interface RelatedPerf {
  sets: SetEntry[];
  date: string;
  /** Name der Übung, aus der die Zahlen stammen — gehört in die Anzeige. */
  exName: string;
}

export type PrescReason = "start" | "up" | "rep" | "down" | "hold" | "lighter";

/** Output of `presc()` — the suggestion shown on the workout card. */
export interface Prescription {
  /** Suggested weight as string for the input (empty if not weighted/unknown). */
  w: string;
  /** Suggested rep / hold target as string. */
  r: string;
  /** Human-readable line ("Heute: 3 × 10 @ 20 kg — hoch!"). */
  line: string;
  /** Suggested weight numeric, already rounded to 2.5 kg — for coaching chips. */
  suggestedWeight?: number;
  /** Why the suggestion changed — drives line text and coaching chips. */
  reason?: PrescReason;
}

/** A resolved template slot: the chosen exercise plus its swap pool. */
export interface ResolvedSlot {
  ex: Exercise;
  slotKey: string;
  pool: Exercise[];
}

import { bewegungKey, eineJeBewegung } from "@/lib/varianten";
import { schontMuskeln } from "@/lib/erholung";
import { wochenziel } from "@/lib/wochenziel";
import { SUPERSATZ_BUDGET_MIN } from "@/lib/supersaetze";
import type { Plateau } from "@/lib/plateau";
import { muskelBedarf } from "@/lib/session-fallback";
import { atlasKopf, fehlerAus, geraeteDatum } from "@/lib/atlas/client";
import type { AtlasFehlerArt } from "@/lib/atlas/fehler";
import { buildCoachContext, lageBlock } from "@/lib/coach-context";
import { fatigueState } from "@/lib/fatigue";
import type { PhaseState } from "@/lib/periodization";
import { passtZurSchonung, reqOk, STUDIO_HANTELN } from "@/lib/progression";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";
import type { DailySession, SessionVariant } from "@/lib/session-model";
import type {
  BodyMetric,
  CardioSession,
  Exercise,
  EquipKey,
  Muscle,
  LoggedSession,
  InjuryArea,
} from "@/lib/types";

/**
 * Client-Orchestrierung der ATLAS-Komposition: Payload bauen, Endpunkt rufen,
 * Antwort in eine DailySession heben. Der Aufrufer (Heute-Seite) zeigt sofort
 * den deterministischen Fallback und ersetzt ihn, wenn ATLAS antwortet.
 */

/** Übungen, die heute wählbar sind: Equipment-gefiltert, ohne Cardio-Blöcke,
 *  ohne vom Nutzer deaktivierte Übungen. */
export function availableExercises(
  allLib: Exercise[],
  has: (k: string) => boolean,
  disabled?: readonly string[],
): Exercise[] {
  const blocked = disabled?.length ? new Set(disabled) : undefined;
  return allLib.filter(
    (e) => e.pattern !== "cardio" && reqOk(e, has) && !blocked?.has(e.id),
  );
}

/** Kompakte Zuletzt-verwendet-Zeilen — ATLAS soll NICHT dieselbe Einheit
 *  wiederholen und bekommt dafür die jüngste Übungs-Historie. */
function recentUseBlock(log: LoggedSession[], allLib: Exercise[]): string {
  const byId = new Map(allLib.map((e) => [e.id, e]));
  const lines: string[] = [];
  for (const s of log.slice(-4).reverse()) {
    const names = (s.exercises ?? [])
      .map((e) => byId.get(e.id)?.name ?? e.name)
      .slice(0, 8)
      .join(", ");
    // Ort mitschreiben: wer zwischen Zuhause und Studio wechselt, hat je Ort
    // andere Übungen — ATLAS soll das nicht für Willkür halten.
    if (names) lines.push(`- ${s.date.slice(0, 10)}${s.ort ? ` (${s.ort})` : ""}: ${names}`);
  }
  return lines.length ? `Zuletzt trainierte Übungen:\n${lines.join("\n")}` : "";
}

export interface AtlasSessionRequest {
  allLib: Exercise[];
  has: (k: string) => boolean;
  log: LoggedSession[];
  body: BodyMetric[];
  cardio: CardioSession[];
  exerciseNotes?: Record<string, string>;
  budgetMin: number;
  wish?: string;
  variant?: SessionVariant;
  backSafe?: boolean;
  injuries?: InjuryArea[];
  persona?: string;
  equip?: readonly EquipKey[];
  ortId?: string;
  fokusMuskeln?: Muscle[];
  geschont?: Muscle[];
  plateaus?: readonly Plateau[];
  readinessLine?: string;
  /** Vom Nutzer deaktivierte Übungs-Ids — landen nicht im ATLAS-Pool. */
  disabled?: string[];
  /** Trainingsort heute (Name + Geräte-Namen) — für Begründung und Briefing;
   *  die harte Grenze bleibt `availableIds`. */
  ort?: { name: string; geraete: string[]; nurGeraete?: boolean };
  /** Stand im Trainingsblock und laufende Entlastungswoche (lib/coach-context.ts). */
  phase?: PhaseState;
  deloadActive?: boolean;
}

/**
 * Warum die Anfrage scheiterte — der Aufrufer soll es SAGEN können. Die Arten
 * kommen vom Server (lib/atlas/fehler.ts); dazu `zeit`, wenn die Oberfläche
 * selbst nicht länger gewartet hat.
 *
 * `abgebrochen` ist KEIN Fehler: so endet jede Anfrage, die von einer neueren
 * verdrängt wurde (Weiterklicken am Zeitregler) — dazu gehört keine Meldung.
 */
export type AtlasFehler = AtlasFehlerArt | "zeit" | "wenig" | "schonung";

/** So viele wählbare Übungen braucht ATLAS mindestens für einen Plan. */
export const ATLAS_MIN_UEBUNGEN = 5;

/**
 * Wie viele Übungen der Ort mit seinen Geräten hergibt: `aktiv` sind planbar,
 * `ausgeblendet` hat der Nutzer im Katalog abgeschaltet. Erklärt, warum ATLAS
 * nicht plant, wenn zu wenige übrig sind.
 */
export function uebungsLage(
  allLib: Exercise[],
  has: (k: string) => boolean,
  disabled?: readonly string[],
): { aktiv: number; ausgeblendet: number } {
  const anzahl = (pool: Exercise[]) => new Set(pool.map((e) => bewegungKey(e.id))).size;
  const moeglich = anzahl(availableExercises(allLib, has));
  const aktiv = anzahl(availableExercises(allLib, has, disabled));
  return { aktiv, ausgeblendet: moeglich - aktiv };
}

export type AtlasSessionErgebnis =
  | { session: DailySession }
  | { fehler: AtlasFehler };

/** Ruft /api/atlas/session. Wirft NIE — jeder Ausgang kommt als Ergebnis
 *  zurück, damit der Aufrufer seinen Ladezustand sicher beenden kann. */
export async function requestAtlasSession(
  req: AtlasSessionRequest,
  opts: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<AtlasSessionErgebnis> {
  // Ein Plan mit Nachdenken braucht 20 s bis über eine Minute. Die Geduld
  // darf darüber liegen: der Basisplan steht längst, und die Oberfläche ist
  // währenddessen nicht gesperrt.
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 120_000);
  const weiterreichen = () => ctrl.abort();
  opts.signal?.addEventListener("abort", weiterreichen);
  const vonAussen = () => opts.signal?.aborted === true;
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false)
      return { fehler: "netz" };
    let avail = availableExercises(req.allLib, req.has, req.disabled);
    // Zu wenig Auswahl ist kein „nicht eingerichtet“: die Oberfläche nennt
    // die Zahlen und wo es sich ändern lässt.
    if (new Set(avail.map((e) => bewegungKey(e.id))).size < ATLAS_MIN_UEBUNGEN) return { fehler: "wenig" };
    // Dieselben ausgeschlossenen Übungen wie im Basisplan. Bei zu kleiner
    // Auswahl bleibt der lokale Plan, statt die Schonung aufzuheben.
    avail = eineJeBewegung(avail.filter((e) => passtZurSchonung(e, req) && schontMuskeln(e, req.geschont)), {
      log: req.log, ort: req.ort?.name, ortId: req.ortId, equip: req.equip, wish: req.wish,
    });
    if (avail.length < ATLAS_MIN_UEBUNGEN) return { fehler: "schonung" };

    const bedarf = muskelBedarf(req.log, req.allLib, req.fokusMuskeln);
    const fokus = req.fokusMuskeln?.filter((m) =>
      bedarf.get(m)?.fokus && avail.some((e) => muscleOf(e).primary === m)
    ) ?? [];
    const contextParts = [
      lageBlock({ phase: req.phase, deloadActive: req.deloadActive, fatigue: fatigueState(req.log, req.cardio) }),
      req.budgetMin <= SUPERSATZ_BUDGET_MIN && !req.backSafe && !req.phase?.due && !req.deloadActive && !req.phase?.returning
        ? "Bei wenig Zeit bevorzugt ein Paar gegenüberliegender Muskelgruppen wie Brustpresse und Rudern mit mindestens 2 Sätzen ab 8 Wiederholungen einplanen. Den Wechsel aktiviert der Nutzer freiwillig."
        : "",
      req.has(STUDIO_HANTELN)
        ? "Trainiere an den ausgewählten Life-Fitness-Maschinen. Ergänze passende Kurz- oder Langhantelübungen, wenn Erholung, Trainingsziel und Zeit es erlauben. Vermeide doppelte Bewegungen."
        : "",
      req.fokusMuskeln?.length && (!req.variant || req.variant === "normal")
        ? fokus.length
          ? `Heute nur diese Profilschwerpunkte bevorzugen, je eine passende Übung einplanen: ${fokus.map((m) => MUSCLE_LABEL[m]).join(", ")}.`
          : "Heute keine zusätzliche Priorität für den Profilfokus. Berücksichtige Erholung, Wochenvolumen und Ausstattung."
        : "",
      buildCoachContext({
        log: req.log,
        allLib: req.allLib,
        body: req.body,
        cardio: req.cardio,
        exerciseNotes: req.exerciseNotes,
        phase: req.phase,
        geschont: req.geschont,
        plateaus: req.plateaus,
      }),
      recentUseBlock(req.log, req.allLib),
      req.readinessLine ?? "",
      req.backSafe
        ? "Rückenschonung aktiv: Belastete Kniebeugen und Hüftbeugen stehen heute nicht zur Wahl, der Rumpf arbeitet stabilisierend."
        : "",
    ].filter(Boolean);

    const res = await fetch("/api/atlas/session", {
      method: "POST",
      headers: atlasKopf(),
      signal: ctrl.signal,
      body: JSON.stringify({
        datum: geraeteDatum(),
        availableIds: avail.map((e) => e.id),
        customExercises: avail
          .filter((e) => e.custom)
          .map((e) => {
            const m = muscleOf(e);
            return {
              id: e.id,
              name: e.name,
              pattern: e.pattern,
              muscle: MUSCLE_LABEL[m.primary],
            };
          }),
        budgetMin: req.budgetMin,
        wish: req.wish,
        variant: req.variant ?? "normal",
        context: contextParts.join("\n\n"),
        persona: req.persona,
        ort: req.ort,
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      configured?: boolean;
      fehler?: unknown;
      session?: {
        name: string;
        focus: string;
        briefing: string;
        items: DailySession["items"];
      };
    } | null;
    if (!res.ok || !data?.ok) return { fehler: fehlerAus(res.status, data) };
    const erlaubt = new Set(avail.map((e) => e.id));
    if (!data.session?.items?.length || data.session.items.some((it) => !erlaubt.delete(it.exerciseId)))
      return { fehler: "unbrauchbar" };
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return {
      session: {
        id: `today-${date}-${Date.now() % 100000}`,
        date,
        name: data.session.name,
        focus: data.session.focus,
        briefing: data.session.briefing,
        items: data.session.items,
        source: "atlas",
        fokusMuskeln: req.fokusMuskeln,
        geschont: req.geschont,
        wochenziel: wochenziel(req.log).ziel,
        wish: req.wish || undefined,
        variant: req.variant ?? "normal",
        createdAt: now.toISOString(),
        schemaVersion: 1,
      },
    };
  } catch {
    // Der ganze Rumpf liegt im try — vorher standen availableExercises,
    // buildCoachContext und recentUseBlock DAVOR und konnten die Promise
    // rejecten; dann blieb der Ladezustand des Aufrufers für immer stehen.
    // Abbruch von außen, eigene Geduld zu Ende, oder die Verbindung riss ab.
    return { fehler: vonAussen() ? "abgebrochen" : ctrl.signal.aborted ? "zeit" : "netz" };
  } finally {
    clearTimeout(t);
    opts.signal?.removeEventListener("abort", weiterreichen);
  }
}

import { katalogNr, modelleFuer } from "@/lib/life-fitness";
import type { DailySession } from "@/lib/session-model";
import type { EquipKey, Exercise, LoggedSession } from "@/lib/types";

// Gleichartige Bewegungen teilen einen Platz im Plan. Gewicht, Anleitung und
// Protokoll bleiben pro Übungs-ID getrennt. Die erste ID ist die Standardwahl.
// An Kombigeräten bleiben unterschiedliche Bewegungen unabhängig (z. B. 008).
const gruppen = [
  ["leg_press", "linear_leg_press"],
  ["leg_curl", "seated_leg_curl", "kneeling_curl"],
  ["chest_press_machine", "dual_axis_press", "incline_press_machine", "decline_press_machine"],
  ["assisted_dip", "seated_dip", "station_dips"],
  ["pec_deck", "cable_fly"],
  ["curl_machine", "cable_curl"],
  ["lateral_machine", "cable_lateral"],
  ["seated_back_extension", "back_ext"],
  ["crunch_machine", "decline_crunch", "rocking_crunch"],
  ["lat_pulldown", "pulldown_machine", "assisted_chin"],
  ["pushdown", "tri_cable_oh", "extension_machine"],
  ["torso_rotation", "cable_chop"],
  ["calf_extension", "calf_seated"],
  ["cable_row", "row_machine"],
];
const gruppe = new Map(gruppen.flatMap((ids) => ids.map((id) => [id, ids[0]] as const)));

export function bewegungKey(id: string): string {
  return gruppe.get(id) ?? id;
}

/** Alte Pläne vor dem Start bereinigen. Slot-IDs und Reihenfolge bleiben erhalten. */
export function eindeutigerPlan(plan: DailySession): DailySession {
  const gesehen = new Set<string>();
  const items = plan.items.filter(({ exerciseId }) => {
    const key = bewegungKey(exerciseId);
    if (gesehen.has(key)) return false;
    gesehen.add(key);
    return true;
  });
  return items.length === plan.items.length ? plan : { ...plan, items };
}

/** Ältere Protokolle enthalten nur den damaligen Ortsnamen. */
export function gleicherOrt(
  s: Pick<LoggedSession, "ort" | "ortId">,
  name: string,
  id?: string,
): boolean {
  if (s.ortId && id) return s.ortId === id;
  if (typeof s.ort !== "string") return false;
  const damals = s.ort.trim().toLowerCase();
  // Vor der Einführung stabiler Orts-IDs hieß das voreingestellte Studio „Studio“.
  return damals === name.trim().toLowerCase() || (id === "gym_studio" && damals === "studio");
}

interface Auswahl {
  log?: readonly LoggedSession[];
  ort?: string;
  ortId?: string;
  equip?: readonly EquipKey[];
  disabled?: readonly string[];
  wish?: string;
}

function letzteStationen(opts: Auswahl): Map<string, number> {
  const zuletzt = new Map<string, number>();
  for (const s of opts.log ?? []) {
    if (
      s.isExam ||
      s.isDeload ||
      (opts.ort && (s.ort || s.ortId) && !gleicherOrt(s, opts.ort, opts.ortId))
    )
      continue;
    const zeit = Date.parse(s.date);
    for (const ex of s.exercises ?? []) {
      if (!gruppe.has(ex.id) || !ex.sets?.some((satz) => !satz.warmup && Number(satz.reps) > 0))
        continue;
      if (zeit > (zuletzt.get(ex.id) ?? 0)) zuletzt.set(ex.id, zeit);
    }
  }
  return zuletzt;
}

/** Erst Ort, Schonung und Suche filtern. Unter den passenden Varianten haben
 *  explizite Wünsche und zuletzt am Ort genutzte Stationen Vorrang. */
export function eineJeBewegung(pool: Exercise[], opts: Auswahl = {}): Exercise[] {
  // Ohne zwei Varianten derselben Bewegung braucht es keinen Log-Scan.
  let zuletzt: Map<string, number> | undefined;
  const wunsch = opts.wish?.toLowerCase();
  const nummern = wunsch?.match(/\b\d{3}\b/g);
  const rang = (e: Exercise) => {
    zuletzt ??= letzteStationen(opts);
    const modelle = modelleFuer(e, opts.equip ?? []);
    const genannt =
      wunsch?.includes(e.name.toLowerCase()) ||
      modelle.some((m) => nummern?.includes(katalogNr(m)));
    return [
      Number(!opts.disabled?.includes(e.id)),
      Number(!!genannt),
      Number(modelle.length > 0),
      zuletzt.get(e.id) ?? 0,
      Number(e.id === bewegungKey(e.id)),
    ];
  };
  const auswahl = new Map<string, Exercise>();
  for (const ex of pool) {
    const key = bewegungKey(ex.id);
    const alt = auswahl.get(key);
    if (alt) {
      const a = rang(alt),
        b = rang(ex);
      const kriterium = a.findIndex((v, i) => v !== b[i]);
      if (kriterium < 0 || a[kriterium] > b[kriterium]) continue;
    }
    auswahl.set(key, ex);
  }
  return [...auswahl.values()];
}

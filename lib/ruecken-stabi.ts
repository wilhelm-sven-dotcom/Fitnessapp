import type { ActiveSessionState } from "@/lib/active-session";
import type { Exercise, InjuryArea, Muscle, StabiEintrag, TrafficLight } from "@/lib/types";
import { muscleOf } from "@/lib/volume";

export const STABI = {
  deadbug: {
    name: "Dead Bug",
    start: "Leg dich auf den Rücken. Hebe die Arme und winkle Hüfte und Knie an.",
    bewegung: "Senke beim Ausatmen einen Arm und das gegenüberliegende Bein langsam ab. Halte den Rumpf ruhig. Komm zurück und wechsle die Seite.",
    leicht: "Lass die Arme liegen und tippe nur mit einer Ferse kurz auf die Matte.",
  },
  birddog: {
    name: "Bird Dog",
    start: "Beginne im Vierfüßlerstand. Hände unter die Schultern, Knie unter die Hüften.",
    bewegung: "Strecke einen Arm und das gegenüberliegende Bein langsam aus. Halte das Becken gerade und atme weiter. Komm zurück und wechsle die Seite.",
    leicht: "Lass beide Hände auf der Matte und schiebe nur einen Fuß am Boden zurück.",
  },
} as const;

export function stabiEintraege(werte: unknown): StabiEintrag[] {
  const ergebnis: StabiEintrag[] = [];
  if (Array.isArray(werte)) for (const w of werte) {
    if ((w?.id === "deadbug" || w?.id === "birddog") && Number.isInteger(w.proSeite) &&
        w.proSeite >= 1 && w.proSeite <= 6 && !ergebnis.some(e => e.id === w.id))
      ergebnis.push({ id: w.id, proSeite: w.proSeite });
  }
  return ergebnis;
}

export function stabiText(werte: unknown): string {
  return stabiEintraege(werte).map(s => STABI[s.id].name + " · " + s.proSeite + " je Seite").join("  /  ");
}

/** Nur ein ausdrücklich gewählter Abschluss. Kein zusätzliches Gerät,
 * keine Lastprogression und keine Auswirkung auf Kraftrekorde. */
export function stabiPlan(
  st: ActiveSessionState,
  ampel: TrafficLight | null,
  allLib: Exercise[],
  optionen: { schonung: boolean; geschont: Muscle[]; verletzungen?: InjuryArea[]; inaktiv: string[] },
) {
  const { schonung, geschont, verletzungen = [], inaktiv } = optionen;
  const ids: StabiEintrag["id"][] = [];
  const fertig = stabiEintraege(st.rueckenStabi);
  const geuebt = new Set<string>();
  let rumpf = 0;
  let erschoepft = false;
  const byId = new Map(allLib.map(e => [e.id, e]));
  for (const item of st.session.items) {
    const ex = byId.get(item.exerciseId);
    if (!ex || ex.pattern === "cardio") continue;
    const direkt = muscleOf(ex).primary === "core";
    for (const s of st.entries[item.id] ?? []) {
      if (s.warmup || !(Number(s.reps) > 0)) continue;
      geuebt.add(ex.id);
      if (direkt) rumpf++;
      if ((direkt || ex.backCaution) && (s.rir === 0 || s.intensity === 5)) erschoepft = true;
    }
  }
  const sparsam = rumpf > 0 || st.readiness?.energy === 1;
  const begrenzt = (grund: string) => ({ grund, ids, fertig });
  if (ampel === "red" || ampel === "yellow")
    return begrenzt("Heute auslassen. Wenn Beschwerden anhalten oder wiederkehren, lass sie ärztlich oder physiotherapeutisch abklären.");
  if (schonung || st.backSafe || st.readiness?.back === 1 || geschont.includes("core") ||
      geschont.includes("back") || st.session.variant === "reset")
    return begrenzt("Heute ist Schonung vorgesehen. Lass den Zusatzblock aus.");
  if (erschoepft || rumpf >= 3)
    return begrenzt("Dein Rumpf wurde heute schon stark belastet. Für heute reicht es.");
  if (!ampel) return begrenzt("Wähle zuerst oben, wie sich dein Rücken anfühlt.");
  if (!geuebt.size) return begrenzt("Der Block ergänzt ein Krafttraining.");
  // Beim Vierfüßlerstand lasten Schulter, Handgelenk und Knie auf der Matte.
  const stuetz = !verletzungen.some(v => ["schulter", "ellbogen", "handgelenk", "knie"].includes(v)) &&
    !geschont.includes("shoulders") && !geschont.includes("quads");
  for (const id of ["deadbug", "birddog"] as const) {
    if (geuebt.has(id) || inaktiv.includes(id) || !byId.has(id)) continue;
    if (id === "birddog" && !stuetz) continue;
    if (id === "deadbug" && (verletzungen.includes("schulter") || geschont.includes("shoulders"))) continue;
    ids.push(id);
    if (sparsam) break;
  }
  return { ids, fertig, grund: ids.length ? "" : "Heute ist keine weitere passende Übung auf der Matte verfügbar." };
}

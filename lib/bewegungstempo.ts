import type { Exercise } from "./types";

export type Tempo = { hin: number; zurueck: number };
export type Phase = keyof Tempo;
type Phasen = Record<Phase, string>;

/** Reihenfolge ab der Ausgangsstellung, z. B. startet eine Kniebeuge
 * abwärts, eine Brustpresse dagegen mit dem Druck. Keine Taktvorgabe
 * für Zeitübungen, explosive Bewegungen und rein negative Wiederholungen. */
export function bewegungstempo(ex: Exercise, gespeichert?: Tempo) {
  if (ex.unit !== "Wdh" || ex.pattern === "cardio" ||
      ["kb_swing", "push_press", "pullup_negative"].includes(ex.id)) return null;
  const { id, pattern } = ex;
  let phasen: Phasen = { hin: "Hin", zurueck: "Zurück" };
  let vorschlag: Tempo = { hin: 2, zurueck: 2 };
  if (!ex.custom) {
    if (["leg_press", "linear_leg_press"].includes(id)) {
      phasen = { hin: "Wegdrücken", zurueck: "Zurück" };
      vorschlag = { hin: 2, zurueck: 3 };
    } else if (id === "leg_extension" || id === "birddog" || id === "deadbug") {
      phasen = { hin: "Strecken", zurueck: "Zurück" };
    } else if (["leg_curl", "seated_leg_curl", "kneeling_leg_curl"].includes(id)) {
      phasen = { hin: "Beugen", zurueck: "Zurück" };
    } else if ((pattern === "squat" || pattern === "lunge") && id !== "stepup" ||
        ["rdl_db", "rdl_bar", "rdl_single", "good_morning", "pushup", "pushup_deficit",
          "dips", "bench_dips", "diamond_pushup", "pike_pushup", "assisted_dip"].includes(id)) {
      phasen = { hin: "Absenken", zurueck: "Hoch" };
      vorschlag = { hin: 3, zurueck: 2 };
    } else if (pattern === "hpull" || pattern === "vpull") {
      phasen = { hin: "Ziehen", zurueck: "Zurück" };
    } else if (["pec_deck", "cable_fly", "db_fly"].includes(id)) {
      phasen = { hin: "Schließen", zurueck: "Öffnen" };
    } else if ((pattern === "hpush" || pattern === "vpush") && ex.req.some(r => r.startsWith("m_"))) {
      phasen = { hin: "Drücken", zurueck: "Zurück" };
      vorschlag = { hin: 2, zurueck: 3 };
    } else if (pattern === "calf") {
      phasen = { hin: "Anheben", zurueck: "Absenken" };
    }
  }
  const sek = (p: Phase) => {
    const n = gespeichert?.[p];
    return n && Number.isInteger(n) && n >= 1 && n <= 6 ? n : vorschlag[p];
  };
  return { phasen, vorschlag, tempo: { hin: sek("hin"), zurueck: sek("zurueck") } };
}

/** Aus der Uhr berechnen. Verzögerte Timer holen keine Impulse nach. */
export function takt(tempo: Tempo, sekunde: number) {
  const dauer = tempo.hin + tempo.zurueck;
  const s = sekunde % dauer;
  const phase: Phase = s < tempo.hin ? "hin" : "zurueck";
  return {
    phase,
    wechsel: s === 0 || s === tempo.hin,
    rest: (phase === "hin" ? tempo.hin : dauer) - s,
  };
}

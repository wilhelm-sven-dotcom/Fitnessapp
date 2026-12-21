import type {
  Exercise,
  InjuryArea,
  LastPerf,
  Prescription,
  PrescReason,
  SetEntry,
} from "@/lib/types";
import { istGeraeteUebung, istHantelUebung, MASCHINEN_KEYS } from "@/lib/exercises";
import { erfuellt } from "@/lib/life-fitness";
import { STATIONEN } from "@/lib/studio";
import { fmtGewicht } from "@/lib/format";

const stufe = (step?: number) => (step && Number.isFinite(step) && step > 0 ? step : 2.5);

/** Round to the user's smallest available weight increment (default 2.5 kg). */
export const roundStep = (x: number, step = 2.5) => {
  const s = stufe(step);
  return Math.round(x / s) * s;
};

/** Die erlaubte Spanne des Live-Coachs endet an der letzten ladbaren Stufe
 * innerhalb von ±10 % der Last oder einem Schritt, falls dieser größer ist. */
export function liveCoachGewicht(bisher: number, vorschlag: number, step: number): number | undefined {
  if (![bisher, vorschlag, step].every((n) => Number.isFinite(n) && n > 0)) return undefined;
  const spielraum = Math.max(bisher * 0.1, step);
  if (Math.abs(vorschlag - bisher) > spielraum) return undefined;
  const unten = Math.ceil((bisher - spielraum) / step) * step;
  const oben = Math.floor((bisher + spielraum) / step) * step;
  const gewicht = Math.min(oben, Math.max(unten, roundStep(vorschlag, step)));
  // Auch bei manuell eingegebenen Zwischenwerten die Richtung beibehalten.
  if (!Number.isFinite(gewicht) || gewicht <= 0 || gewicht === bisher) return undefined;
  if (Math.sign(gewicht - bisher) !== Math.sign(vorschlag - bisher)) return undefined;
  return gewicht;
}

/**
 * Die nächste ladbare Stufe ÜBER bzw. UNTER einem Gewicht, auf dem Raster der
 * eingestellten Gewichtsstufe. Vorher stieg und fiel das Gewicht immer um
 * 2,5 kg und wurde dann aufs Raster gerundet — bei einer 5-kg-Stufe (Stapel
 * am Gerät) rundete „etwas leichter“ so auf dasselbe Gewicht zurück.
 */
export function stufeHoch(w: number, step = 2.5): number {
  const s = stufe(step);
  return (Math.floor(w / s + 1e-9) + 1) * s;
}

export function stufeRunter(w: number, step = 2.5): number {
  const s = stufe(step);
  return Math.max(s, (Math.ceil(w / s - 1e-9) - 1) * s);
}

/**
 * Einstieg nach einer Trainingslücke (Tage seit der letzten Einheit):
 * bis 13 Tage normal weiter, ab 14 Tagen „ruhig“ (gleiches Gewicht, unterste
 * Wiederholungszahl), ab 28 Tagen „leichter“ (10 % weniger, unterste
 * Wiederholungszahl). Kraft hält sich zwei bis drei Wochen; die alte Grenze
 * von 6 Tagen bremste schon nach einer normalen Wochenpause.
 */
export type PauseStufe = "ruhig" | "leichter";
export const PAUSE_RUHIG_AB_TAGEN = 14;
export const PAUSE_LEICHTER_AB_TAGEN = 28;
const PAUSE_LEICHTER_FAKTOR = 0.9;

export function pauseStufe(daysAgo: number | null | undefined): PauseStufe | undefined {
  if (daysAgo == null || !Number.isFinite(daysAgo)) return undefined;
  if (daysAgo >= PAUSE_LEICHTER_AB_TAGEN) return "leichter";
  if (daysAgo >= PAUSE_RUHIG_AB_TAGEN) return "ruhig";
  return undefined;
}

/** Bei kleinen Lasten kann das Raster 0 kg, zweimal dasselbe Gewicht
 *  oder bereits das Arbeitsgewicht ergeben. Nur echte Vorstufen anzeigen. */
export function warmupSets(workingWeight: number, step = 2.5): SetEntry[] {
  const lasten = [0.4, 0.65].map((anteil) => roundStep(workingWeight * anteil, step));
  return [...new Set(lasten)]
    .filter((w) => w > 0 && w < workingWeight)
    .map((w) => ({ weight: String(w), reps: "5", warmup: true }));
}

/** Alt-Token → EquipKey (Bestandsdaten und eigene Übungen bleiben gültig). */
const REQ_ALIAS: Record<string, string> = { dumbbell: "db", kettlebell: "kb" };

/** Pseudo-Key in `has()`: der Ort plant nur an Geräten (Maschinen + Kabelzug).
 *  So greift die Regel überall, wo `reqOk` filtert — Basisplan, ATLAS-Anfrage,
 *  Tauschen, Zähler —, ohne dass jede Stelle den Ort kennen muss. */
export const NUR_GERAETE = "nur-geraete";
export const NUR_LIFE_FITNESS = "nur-life-fitness";
export const STUDIO_HANTELN = "studio-hanteln";

export function reqOk(ex: Exercise, has: (k: string) => boolean): boolean {
  // Im reinen Modellmodus reichen „irgendeine Maschine“ und freie Übungen
  // nicht. hasFuer stellt nur die Funktionen konkret ausgewählter Modelle bereit.
  if (has(NUR_LIFE_FITNESS) && (ex.custom || !ex.req?.length || ex.req.includes("machine") || ex.req.includes("none"))) return false;
  if (has(NUR_GERAETE) && ex.pattern !== "cardio" && !istGeraeteUebung(ex) &&
      !(has(STUDIO_HANTELN) && istHantelUebung(ex))) return false;
  return (ex.req || ["none"]).every((tok) => {
    if (tok === "none") return true;
    if (tok === "weight") return has("db") || has("kb") || has("bar");
    // Alt: eine eigene Übung „an einer Maschine“ — irgendein Gerät genügt.
    if (tok === "machine") return MASCHINEN_KEYS.some(has) || Object.keys(STATIONEN).some(has);
    return erfuellt(REQ_ALIAS[tok] ?? tok, ex.id, has);
  });
}

export function poolFor(
  pattern: string,
  has: (k: string) => boolean,
  allLib: Exercise[],
  /** Deaktivierte Übungs-Ids — nur die PLANUNGS-Pfade filtern damit. */
  blocked?: ReadonlySet<string>,
): Exercise[] {
  return allLib.filter((e) => e.pattern === pattern && reqOk(e, has) && !blocked?.has(e.id));
}

/** Heavy hinges to avoid when the lower back is irritated. */
const HEAVY_HINGE = new Set(["rdl_db", "hip_thrust"]);

/**
 * Whether an exercise meaningfully loads an injured area (pattern-based, no
 * per-exercise data needed). Used for persistent, profile-driven injury sparing.
 */
export function stressesInjury(ex: Exercise, injury: InjuryArea): boolean {
  switch (injury) {
    case "rücken":
      return !!ex.backCaution || HEAVY_HINGE.has(ex.id);
    case "knie":
      return ex.pattern === "squat" || ex.pattern === "lunge";
    case "schulter":
      return ex.pattern === "vpush" || ex.pattern === "lateral";
    case "ellbogen":
      return ex.pattern === "arm";
    case "handgelenk":
      return ex.pattern === "hpush" || ex.pattern === "vpush";
    default:
      return false;
  }
}

/** Gemeinsame Vorauswahl für Basisplan und ATLAS, auch bei wenigen Geräten. */
export function passtZurSchonung(
  ex: Exercise,
  opts: { backSafe?: boolean; injuries?: InjuryArea[] },
): boolean {
  if (
    opts.backSafe &&
    (stressesInjury(ex, "rücken") || (ex.pattern === "core" && !ex.backStabilizer))
  )
    return false;
  return !opts.injuries?.some((i) => stressesInjury(ex, i));
}

interface RirResult {
  weight: number | null;
  repTarget: number;
  reason: PrescReason;
}

const imZiel = (ex: Exercise, wert: number) => Math.max(ex.repLow, Math.min(ex.repHigh, wert));

/**
 * Eine Last mit ihren eigenen Wiederholungen und Reserven auswerten.
 * Bei wechselnden Gewichten zählt das am häufigsten tatsächlich bewegte,
 * bei Gleichstand die kleinere Last. So wird aus 100 kg × 5 und 80 kg × 12
 * weder 100 kg × 12 noch eine Steigerung auf 102,5 kg.
 */
function ausgangslage(ex: Exercise, sets: SetEntry[]) {
  const arbeit = sets.filter((s) => !s.warmup);
  const voll = arbeit.filter((s) => Number.isFinite(Number(s.reps)) && Number(s.reps) > 0);
  const mitLast = ex.weighted && ex.unit !== "Sek";
  let weight: number | null = null;
  let vergleichbar = voll;
  if (mitLast) {
    const haeufigkeit = new Map<number, number>();
    for (const s of voll) {
      const w = Number(s.weight);
      if (Number.isFinite(w) && w > 0) haeufigkeit.set(w, (haeufigkeit.get(w) ?? 0) + 1);
    }
    const lasten = [...haeufigkeit.entries()].sort(([a, n], [b, m]) => m - n || a - b);
    weight = lasten[0]?.[0] ?? null;
    vergleichbar = voll.filter((s) => Number(s.weight) === weight);
  }

  const reps = vergleichbar.map((s) => Number(s.reps)).sort((a, b) => a - b);
  const timed = ex.unit === "Sek";
  const aufwand = vergleichbar
    .map((s) => (timed ? s.intensity : s.rir))
    .filter(
      (n): n is number =>
        n != null && Number.isFinite(n) && (timed ? n >= 1 && n <= 5 : n >= 0 && n <= 4),
    );
  // Mit Anstrengungsangabe genügen zwei bestätigte Sätze, ohne diese
  // müssen alle geplanten Sätze vorliegen. Lücken geben keine Steigerung frei.
  const minimum = aufwand.length ? Math.min(2, ex.sets) : ex.sets;
  const belastbar =
    reps.length > 0 &&
    reps.length >= minimum &&
    reps.length === arbeit.length &&
    (!aufwand.length || aufwand.length === reps.length);
  return {
    weight,
    aufwand,
    belastbar,
    // Unterer Median: Eine einzelne besonders hohe Zahl ist kein Ziel
    // für jeden Satz des nächsten Trainings.
    mitte: reps[Math.floor((reps.length - 1) / 2)] ?? ex.repLow,
    mindestens: reps[0] ?? 0,
    verfehlt: reps.length >= 2 && reps[reps.length - 1] < ex.repLow,
  };
}

/** Doppelte Progression. Die härteste Rückmeldung hat Vorrang, auch bei
 *  Halteübungen, bei denen ein Mittelwert den Satz am Limit verstecken würde. */
function naechstesZiel(
  ex: Exercise,
  basis: ReturnType<typeof ausgangslage>,
  step: number,
): RirResult {
  const { weight, aufwand, belastbar, mitte, mindestens, verfehlt } = basis;
  const timed = ex.unit === "Sek";
  const oben = mindestens >= ex.repHigh;
  const reserve = aufwand.length ? Math.min(...aufwand) : undefined;
  const leicht = reserve != null && reserve >= 3;
  const halten = imZiel(ex, mitte);

  if (timed || !ex.weighted) {
    const intensiv = Math.max(0, ...aufwand);
    const schwer = timed ? intensiv >= 4 : reserve === 0;
    const plus = timed ? 5 : 1;
    const ausbauen =
      belastbar && mindestens >= ex.repLow && (!aufwand.length || (timed ? intensiv <= 2 : leicht));
    const ziel = imZiel(ex, halten + (schwer ? -plus : ausbauen ? plus : 0));
    return {
      weight: null,
      repTarget: ziel,
      reason: ziel < halten ? "down" : ziel > halten ? "up" : "hold",
    };
  }

  if (weight == null) return { weight: null, repTarget: ex.repLow, reason: "start" };
  if ((reserve === 0 && !oben) || verfehlt) {
    const weniger = stufeRunter(weight, step);
    return weniger < weight
      ? { weight: weniger, repTarget: ex.repLow, reason: "down" }
      : { weight, repTarget: ex.repLow, reason: "hold" };
  }
  if (reserve === 0 || !belastbar) {
    return { weight, repTarget: halten, reason: reserve === 0 ? "hold" : "rep" };
  }
  if (oben || (leicht && mindestens >= ex.repLow)) {
    const mehr = stufeHoch(weight, step);
    // Wie im Live-Coach keine großen Sprünge bei grobem Geräteraster.
    if (mehr <= weight * 1.1) return { weight: mehr, repTarget: ex.repLow, reason: "up" };
  }
  const ziel = imZiel(ex, mitte + 1);
  return { weight, repTarget: ziel, reason: ziel > halten ? "rep" : "hold" };
}

/** Ohne RIR bzw. Intensität bleibt diese Schnittstelle bei null. Die
 *  Wiederholungsregel in presc verwendet dieselbe Vergleichsgrundlage. */
export function rirAdjust(ex: Exercise, sets: SetEntry[], step = 2.5): RirResult | null {
  const basis = ausgangslage(ex, sets);
  return basis.aufwand.length ? naechstesZiel(ex, basis, step) : null;
}

/**
 * Automatic progression toward hypertrophy — RIR-driven, rep-based fallback.
 * `opts.loadMult` scales the suggested weight (daily readiness / deload),
 * `opts.cap` clamps the rep target to the low end (don't chase reps on a low day).
 */
export function presc(
  ex: Exercise,
  lp: LastPerf | Pick<LastPerf, "sets"> | null,
  opts: {
    /** Einstieg nach einer Trainingslücke — siehe `pauseStufe`. */
    pause?: PauseStufe;
    loadMult?: number;
    cap?: boolean;
    step?: number;
    /** Startgewichts-Schätzung für Übungen ohne Historie (lib/start-weight) —
     *  der Aufrufer rechnet, damit progression ↔ start-weight zyklusfrei bleibt. */
    startW?: number;
  } = {},
): Prescription {
  // Cardio blocks (Peloton/Bike) are guidance, not load — the actual ride is
  // recorded by Strava. Return the planned-minute range + the how-to cue.
  if (ex.pattern === "cardio")
    return {
      w: "",
      r: "",
      reason: "hold",
      line: `${ex.repLow}–${ex.repHigh} Min · ${ex.cue}`,
    };

  const weighted = !!ex.weighted;
  const timed = ex.unit === "Sek";
  const lm = opts.loadMult ?? 1;
  const step = stufe(opts.step);
  const gedrosselt = !!opts.pause || opts.cap || lm < 1;

  if (!lp) {
    // Ohne Historie, aber mit Schätzung: konservativer Vorschlag statt leerem
    // Feld — Tagesform/Deload (loadMult) greifen auch hier.
    if (weighted && !timed && opts.startW && opts.startW > 0) {
      const w = roundStep(opts.startW * lm, step);
      if (w > 0 && Number.isFinite(w)) {
        const r = gedrosselt ? ex.repLow : ex.repHigh;
        return {
          w: String(w),
          r: String(r),
          suggestedWeight: w,
          reason: "start",
          line: `Heute: ${ex.sets} × ${ex.repLow}–${ex.repHigh} · Vorschlag ${fmtGewicht(w)} kg — Startgewicht, 2–3 Wdh im Tank`,
        };
      }
    }
    return {
      w: "",
      r: "",
      reason: "start",
      line:
        `Heute: ${ex.sets} × ${ex.repLow}–${ex.repHigh}${timed ? " s" : ""}` +
        (weighted ? " · Startgewicht wählen" : ""),
    };
  }

  const basis = ausgangslage(ex, lp.sets ?? []);
  const ziel = naechstesZiel(ex, basis, step);
  // Auch ohne Last nach einer Pause am unteren Ende der Spanne beginnen.
  // Entlastung immer von der tatsächlichen Leistung aus berechnen. Eine
  // rechnerische Steigerung vor der Reduktion könnte sonst sogar mehr kg ergeben.
  const r = gedrosselt ? ex.repLow : ziel.repTarget;
  let vorweg = opts.pause ? "Ruhig einsteigen" : "Heute";
  let reason: PrescReason = opts.pause ? "lighter" : gedrosselt ? "hold" : ziel.reason;

  if (timed || !weighted) {
    const einheit = timed ? "s halten" : "Wdh";
    return {
      w: "",
      r: String(r),
      reason,
      line: `${vorweg}: ${ex.sets} × ${r} ${einheit}`,
    };
  }

  const referenz = gedrosselt ? (basis.weight ?? 0) : (ziel.weight ?? 0);
  const last = referenz * (opts.pause === "leichter" ? PAUSE_LEICHTER_FAKTOR : 1);
  let w = roundStep(last * lm, step);
  if (ziel.reason === "down" && ziel.weight != null) w = Math.min(w, ziel.weight);
  // Bei einem Ortswechsel kann die alte Last zwischen zwei Stufen liegen.
  // Eine Rundung nach oben würde die Entscheidung „halten“ unterlaufen.
  if (w > referenz) w = Math.floor(referenz / step) * step;
  if (basis.weight == null || !Number.isFinite(w) || w <= 0) {
    return {
      w: "",
      r: String(r),
      reason: "start",
      line: `Heute: ${ex.sets} × ${r} · Startgewicht wählen`,
    };
  }
  if (opts.pause === "leichter" && w < basis.weight && lm === 1)
    vorweg = "Nach langer Pause rund 10 % leichter";
  if (!opts.pause && w < basis.weight) reason = "down";
  if (reason === "rep" && (!basis.belastbar || r <= basis.mitte)) reason = "hold";
  const note =
    reason === "up" ? " · eine Stufe mehr" : reason === "down" ? " · etwas leichter" : "";
  return {
    w: String(w),
    r: String(r),
    suggestedWeight: w,
    reason,
    line: `${vorweg}: ${ex.sets} × ${r} @ ${fmtGewicht(w)} kg${note}`,
  };
}

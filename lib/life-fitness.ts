import type { EquipKey, Exercise, ModellKey } from "@/lib/types";
import type { StationKey, CardioKey } from "@/lib/studio";

/**
 * Herstellerstand Dezember 2026, siehe docs/life-fitness.md. Gespeichert wird
 * nur der stabile Modell-Key. Funktionen des Geräts werden am Ort abgeleitet,
 * nie als zweite, unabhängig löschbare Auswahl in die Geräteliste kopiert.
 */
type Funktion = Exclude<EquipKey, ModellKey | "machine"> | StationKey | CardioKey
  | "flachbank" | "schraegbank" | "zug_einfach" | "zug_doppelt"
  | "zug_oben" | "zug_unten" | "zug_rudern" | "zug_lat" | "zug_trizeps";

export interface Modell {
  key: ModellKey;
  gruppe: string;
  label: string;
  deutsch: string;
  code?: string;
  url: string;
  funktionen: readonly Funktion[];
}

const de = "https://www.lifefitness.com/de-de/produkte/";
const us = "https://www.lifefitness.com/en-us/catalog/";
const kraft = de + "strength-training/";
const steck = kraft + "steckgewichten/";
const kabel = kraft + "cable-machines-functional-trainers/";
const bank = kraft + "benches/life-fitness-";
const cardio = de + "cardio/";
const rad = cardio + "bikes-indoor-cycles/";
const lauf = cardio + "treadmills/";
const cross = cardio + "ellipticals/";

/** URL und Anzeigename können sich unabhängig von der gespeicherten ID ändern. */
function reihe(gruppe: string, basis: string, prefix = "") {
  return (id: string, pfad: string, name: string, deutsch: string, funktionen: Funktion[], code?: string): Modell =>
    ({ key: `lf:${id}`, gruppe, label: prefix + name, deutsch, funktionen, code, url: basis + pfad });
}

const ss = reihe("Insignia", steck + "insignia-series-", "Insignia ");
const op = reihe("Axiom", steck + "axiom-series-", "Axiom ");
const pl = reihe("Plate Loaded", kraft + "stationen-mit-gewichtsscheiben/life-fitness-", "Plate Loaded ");
const cable = reihe("Kabel & Functional", kabel);
const pwr = reihe("PWR Play", kabel, "PWR Play · ");
const bench = reihe("Bänke & Racks", bank);
const band = reihe("Laufbänder", lauf);
const ellipt = reihe("Crosstrainer", cross);
const bike = reihe("Ergometer", rad);
const cycle = reihe("Indoor Cycling", cardio + "indoor-cycling/");
const row = reihe("Rudergeräte", cardio + "rudergerate/");
const home = reihe("Home Gym", kabel);

export const LIFE_FITNESS: readonly Modell[] = [
  ss("ss-lp", "arc-leg-press", "Arc Leg Press", "Beinpresse", ["m_beinpresse"], "SS-LP"),
  ss("ss-le", "leg-extension", "Leg Extension", "Beinstrecker", ["m_beinstrecker"], "SS-LE"),
  ss("ss-lc", "leg-curl", "Leg Curl", "Beinbeuger liegend", ["m_beinbeuger"], "SS-LC"),
  ss("ss-slc", "seated-leg-curl", "Seated Leg Curl", "Beinbeuger sitzend", ["m_beinbeuger_sitzend"], "SS-SLC"),
  ss("ss-ce", "calf-extension", "Calf Extension", "Wadenpresse", ["m_wadenpresse"], "SS-CE"),
  ss("ss-gl", "glute", "Glute", "Gesäßmaschine · Kickback", ["m_glute"], "SS-GL"),
  ss("ss-glb", "glute-bridge", "Glute Bridge", "Hüftheben · Hip Thrust", ["m_glutebridge"], "SS-GLB"),
  ss("ss-haa", "hip-abductor-adductor", "Hip Abductor / Adductor", "Abduktoren und Adduktoren", ["m_abduktion", "m_adduktion"], "SS-HAA"),
  ss("ss-had", "hip-adduction", "Hip Adduction", "Adduktoren", ["m_adduktion"], "SS-HAD"),
  ss("ss-shb", "sit-stand-hip-abductor", "Seated / Standing Hip Abductor", "Abduktoren sitzend oder stehend", ["m_abduktion"], "SS-SHB"),
  ss("ss-cp", "chest-press", "Chest Press", "Brustpresse", ["m_brustpresse"], "SS-CP"),
  ss("ss-cpx", "dual-axis-chest-press", "Dual Axis Chest Press", "Brustpresse mit zwei Achsen", ["m_dual_axis"], "SS-CPX"),
  ss("ss-fly", "pectoral-fly-rear-deltoid", "Pectoral Fly / Rear Deltoid", "Butterfly und Reverse Butterfly", ["m_butterfly"], "SS-FLY"),
  ss("ss-sp", "shoulder-press", "Shoulder Press", "Schulterpresse", ["m_schulterpresse"], "SS-SP"),
  ss("ss-lr", "lateral-raise", "Lateral Raise", "Seitheben", ["m_seitheben"], "SS-LR"),
  ss("ss-rw", "row", "Row", "Rudermaschine", ["m_rudern"], "SS-RW"),
  ss("ss-pd", "pulldown", "Pulldown", "Latzug", ["m_latzug"], "SS-PD"),
  ss("ss-pdx", "dual-axis-pulldown", "Dual Axis Pulldown", "Latzug mit zwei Achsen", ["m_latzug"], "SS-PDX"),
  ss("ss-adc", "assist-dip-chin", "Assist Dip Chin", "Unterstützte Dips und Klimmzüge", ["m_assist"], "SS-ADC"),
  ss("ss-bc", "biceps-curl", "Biceps Curl", "Bizepscurl", ["m_bizeps"], "SS-BC"),
  ss("ss-bcd", "biceps-curl-dependent", "Biceps Curl – Dependent", "Bizepscurl mit gekoppelten Armen", ["m_bizeps"], "SS-BCD"),
  ss("ss-te", "triceps-extension", "Triceps Extension", "Trizepsstrecken", ["m_trizeps"], "SS-TE"),
  ss("ss-tp", "triceps-press", "Triceps Press", "Trizepspresse · Dips sitzend", ["m_dippresse"], "SS-TP"),
  ss("ss-ab", "abdominal", "Abdominal", "Bauchmaschine · Crunch", ["m_bauch"], "SS-AB"),
  ss("ss-abd", "abdominal-advanced", "Abdominal Advanced", "Bauchmaschine · Crunch", ["m_bauch"], "SS ABD"),
  ss("ss-tr", "torso-rotation", "Torso Rotation", "Rumpfdrehung", ["m_rotation"], "SS-TR"),
  ss("ss-be", "back-extension", "Back Extension", "Rückenstrecker sitzend", ["m_rueckenpresse"], "SS-BE"),

  op("op-lp", "leg-press", "Leg Press", "Beinpresse", ["m_beinpresse"], "OP-LP"),
  op("op-le", "leg-extension", "Leg Extension", "Beinstrecker", ["m_beinstrecker"], "OP-LE"),
  op("op-lc", "leg-curl", "Leg Curl", "Beinbeuger liegend", ["m_beinbeuger"], "OP-LC"),
  op("op-lce", "leg-extension-leg-curl", "Leg Extension / Leg Curl", "Beinstrecker und Beinbeuger", ["m_beinstrecker", "m_beinbeuger"], "OP-LCE"),
  op("op-slce", "seated-leg-curl-extension", "Seated Leg Curl / Extension", "Beinbeuger und Beinstrecker sitzend", ["m_beinbeuger_sitzend", "m_beinstrecker"], "OP-SLCE"),
  op("op-hip", "hip-abductor-adductor", "Hip Abductor / Adductor", "Abduktoren und Adduktoren", ["m_abduktion", "m_adduktion"]),
  op("op-cp", "chest-press", "Chest Press", "Brustpresse", ["m_brustpresse"], "OP-CP"),
  op("op-mp", "multi-press", "Multi-Press", "Brustpresse, Schrägbank- und Schulterpresse", ["m_brustpresse", "m_schraegpresse", "m_schulterpresse"], "OP-MP"),
  op("op-fly", "pectoral-fly-rear-deltoid", "Pectoral Fly / Rear Deltoid", "Butterfly und Reverse Butterfly", ["m_butterfly"], "OP-FLY"),
  op("op-sp", "shoulder-press", "Shoulder Press", "Schulterpresse", ["m_schulterpresse"], "OP-SP"),
  op("op-pd", "lat-pulldown", "Lat Pulldown", "Latzug", ["m_latzug"], "OP-PD"),
  op("op-lr", "lat-pulldown-low-row", "Lat Pulldown / Low Row", "Latzug und Rudern am Kabel", ["zug_lat", "zug_rudern"], "OP-LR"),
  op("op-rw", "seated-row", "Seated Row", "Rudermaschine sitzend", ["m_rudern"], "OP-RW"),
  op("op-bc", "biceps-curl", "Biceps Curl", "Bizepscurl", ["m_bizeps"], "OP-BC"),
  op("op-bt", "biceps-triceps", "Biceps / Triceps", "Bizepscurl und Trizepsstrecken", ["m_bizeps", "m_trizeps"], "OP-BT"),
  op("op-te", "triceps-extension", "Triceps Extension", "Trizepsstrecken", ["m_trizeps"], "OP-TE"),
  op("op-ab", "abdominal", "Abdominal", "Bauchmaschine · Crunch", ["m_bauch"], "OP-AB"),
  op("op-abba", "abdominal-back-extension", "Abdominal / Back Extension", "Bauchmaschine und Rückenstrecker", ["m_bauch", "m_rueckenpresse"], "OP-ABBA"),
  reihe("Axiom", kraft)("op-smith", "storage-racks/axiom-series-smith-rack", "Axiom Smith Rack", "Multipresse", ["m_smith"]),

  pl("splllp", "linear-leg-press", "Linear Leg Press", "Lineare Beinpresse", ["m_linearpresse"], "SPLLLP"),
  pl("splle", "leg-extension", "Leg Extension", "Beinstrecker", ["m_beinstrecker"], "SPLLE"),
  pl("spl-kneeling", "kneeling-leg-curl", "Kneeling Leg Curl", "Beinbeuger kniend", ["m_kniebeuger"]),
  pl("splcalf", "calf-raise", "Calf Raise", "Wadenheben sitzend", ["m_waden"], "SPLCALF"),
  pl("splip", "incline-press", "Incline Press", "Schrägbankpresse", ["m_schraegpresse"], "SPLIP"),
  pl("spldcp", "decline-chest-press", "Decline Chest Press", "Negative Brustpresse", ["m_negativpresse"], "SPLDCP"),
  pl("splsp", "shoulder-press", "Shoulder Press", "Schulterpresse", ["m_schulterpresse"], "SPLSP"),
  pl("splpd", "front-pulldown", "Front Pulldown", "Latzug", ["m_latzug"], "SPLPD"),
  pl("splrow", "row", "Row", "Rudermaschine", ["m_rudern"], "SPLROW"),
  pl("splhr", "high-row", "High Row", "Hohes Rudern", ["m_highrow"], "SPLHR"),
  pl("spldip", "seated-dip", "Seated Dip", "Trizepspresse · Dips sitzend", ["m_dippresse"], "SPLDIP"),
  reihe("Plate Loaded", us)("splbc", "strength-training/plate-loaded/life-fitness-biceps-curl", "Plate Loaded Biceps Curl", "Bizepscurl", ["m_bizeps"], "SPLBC"),
  reihe("Plate Loaded", bank)("ssm", "smith-machine", "Smith Machine", "Multipresse", ["m_smith"], "SSM"),

  cable("universal", "universal-cable", "Universal Cable", "Verstellbarer Doppelkabelzug", ["zug_doppelt"]),
  cable("cmdap", "life-fitness-dual-adjustable-pulley", "Dual Adjustable Pulley", "Verstellbarer Doppelkabelzug", ["zug_doppelt"], "CMDAP"),
  cable("dap-pad", "life-fitness-dual-adjustable-pulley-with-stabilization", "Dual Adjustable Pulley with Stabilization", "Doppelkabelzug mit Stabilisationspad", ["zug_doppelt"]),
  cable("op-dap", "life-fitness-dual-adjustable-pulley-2-1", "Dual Adjustable Pulley 2:1", "Doppelkabelzug mit Klimmzugstange", ["zug_doppelt", "pullup"], "OP-DAP"),
  cable("lcm-cc", "adjustable-cable-crossover", "Signature Adjustable Cable Crossover", "Kabelzug über Kreuz", ["zug_doppelt"], "LCM-CC"),
  cable("synrgy", "synrgy", "SYNRGY · Dual Adjustable Pulley", "Functional-Station mit Doppelkabelzug", ["zug_doppelt"]),
  pwr("pwr-2", "pwr-play", "Adjustable Pulley 2:1", "Einzelner Kabelzug", ["zug_einfach"]),
  pwr("pwr-4", "pwr-play", "Adjustable Pulley 4:1", "Einzelner Kabelzug", ["zug_einfach"]),
  pwr("pwr-lat", "pwr-play", "Pulldown", "Latzug am Kabel", ["zug_lat"]),
  pwr("pwr-row", "pwr-play", "Row", "Rudern am Kabel", ["zug_rudern"]),
  pwr("pwr-tri", "pwr-play", "Triceps Pushdown", "Trizepsdrücken am Kabel", ["zug_trizeps"]),
  pwr("pwr-cross", "pwr-play", "Cable Crossover", "Kabelzug über Kreuz und Klimmzugstange", ["zug_doppelt", "pullup"]),
  pwr("pwr-adc", "pwr-play", "Assist Dip / Chin", "Unterstützte Dips und Klimmzüge", ["m_assist"]),
  pwr("pwr-dlat", "pwr-play", "Dual Pulley Pulldown", "Latzug am Doppelkabel", ["zug_lat"]),
  pwr("pwr-drow", "pwr-play", "Dual Pulley Row", "Rudern am Doppelkabel", ["zug_rudern"]),
  pwr("pwr-high", "pwr-play", "Dual Pulley High", "Hoher Kabelzug", ["zug_oben"]),
  pwr("pwr-low", "pwr-play", "Dual Pulley Low", "Tiefer Kabelzug", ["zug_unten"]),
  pwr("pwr-rope", "pwr-play", "Rope Pull", "Endlosseil", ["m_seil"]),
  pwr("pwr-pivot", "pwr-play", "Power Pivot", "Schwenkbare Hantelstange · Landmine", ["m_pivot"]),
  pwr("pwr-bars", "pwr-play", "Sprossen", "Sprossenwand mit Klimmzugstange", ["pullup"]),
  pwr("pwr-versa", "pwr-play", "Versa Station", "Station mit Widerstandsband", ["bands"]),
  pwr("pwr-box", "pwr-play", "Boxing Station", "Boxstation mit Boxsack", ["c_boxen"]),

  bench("lbr-ma", "multi-adjustable-bench", "Multi-Adjustable Bench", "Verstellbare Hantelbank", ["bench"], "LBR-MA"),
  bench("lbr-ad", "adjustable-bench", "Adjustable Bench", "Verstellbare Hantelbank", ["bench"], "LBR-AD"),
  bench("lbr-fb", "flat-bench", "Flat Bench", "Flachbank", ["flachbank"], "LBR-FB"),
  bench("lbr-ub", "utility-bench", "Utility Bench", "Sitzbank mit Lehne", ["m_sitzbank"], "LBR-UB"),
  bench("lbr-db", "adjustable-decline-bench", "Adjustable Decline Bench", "Verstellbare Negativbank", ["flachbank", "m_bauchbank"], "LBR-DB"),
  bench("lbr-of", "olympic-flat-bench", "Olympic Flat Bench", "Flachbank mit Ablage", ["flachbank"], "LBR-OF"),
  bench("lbr-oi", "olympic-incline-bench", "Olympic Incline Bench", "Schrägbank mit Ablage", ["schraegbank"], "LBR-OI"),
  bench("lbr-od", "olympic-decline-bench", "Olympic Decline Bench", "Negativbank mit Ablage", ["m_negativbank"], "LBR-OD"),
  bench("lbr-om", "olympic-military-bench", "Olympic Military Bench", "Schulterdrückbank mit Ablage", ["m_military"], "LBR-OM"),
  bench("lbr-os", "olympic-squat-rack", "Olympic Squat Rack", "Kniebeugenständer", ["m_rack"], "LBR-OS"),
  bench("sac", "arm-curl-bench", "Arm Curl Bench", "Scottbank · Bizeps", ["m_curlbank"], "SAC"),
  bench("lbr-be", "back-extension", "Back Extension", "Rückenstreckerbank", ["m_rueckenstrecker"], "LBR-BE"),
  bench("lbr-ac", "ab-crunch-bench", "Abdominal Crunch Bench", "Bauchtrainer · Crunch", ["m_crunchbank"], "LBR-AC"),
  bench("lrb-ab", "abdominal-bench", "Abdominal Bench", "Bauchbank", ["m_bauchbank"], "LRB-AB"),
  bench("lbr-lr", "leg-raise", "Leg Raise", "Beinheben", ["m_beinheben"], "LBR-LR"),
  bench("lbr-ld", "dip-leg-raise", "Dip / Leg Raise", "Dips und Beinheben", ["m_dips", "m_beinheben"], "LBR-LD"),
  bench("lbr-lc", "chin-dip-leg-raise", "Leg Raise / Dip / Chin", "Beinheben, Dips und Klimmzüge", ["m_beinheben", "m_dips", "pullup"], "LBR-LC"),
  bench("op-fs", "flexibility-trainer", "Flexibility Trainer", "Dehnstation", ["c_mobilitaet"], "OP-FS"),

  band("symbio-runner", "symbio-runner", "Symbio Runner", "Laufband", ["c_lauf"]),
  band("integrity-plus-t", "integrity-commercial-treadmill", "Integrity+ Treadmill", "Laufband", ["c_lauf"]),
  band("integrity-t", "laufband-der-integrity-serie", "Integrity Treadmill", "Laufband", ["c_lauf"]),
  band("aspire-t", "aspire-treadmill", "Aspire Treadmill", "Laufband", ["c_lauf"]),
  band("atmos-t", "atmos-treadmill", "Atmos Treadmill", "Laufband", ["c_lauf"]),
  band("club-t", "club-series-treadmill", "Club Series+ Treadmill", "Laufband", ["c_lauf"]),
  band("f3", "f3-folding-treadmill", "F3 Folding Treadmill", "Klappbares Laufband", ["c_lauf"]),
  band("t3", "t3-treadmill", "T3 Treadmill", "Laufband", ["c_lauf"]),
  band("t5", "t5-treadmill", "T5 Treadmill", "Laufband", ["c_lauf"]),
  ellipt("symbio-incline", "symbio-incline", "Symbio Incline Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("integrity-plus-e", "integrity-cardio-elliptical-cross-trainer", "Integrity+ Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("integrity-e", "ellipsen-crosstrainer-%E2%80%93-integrity-serie", "Integrity Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("aspire-e", "aspire-elliptical-machine", "Aspire Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("atmos-e", "atmos-elliptical", "Atmos Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("club-e", "club-series-elliptical-cross-trainer", "Club Series+ Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("e1", "e1-elliptical-cross-trainer", "E1 Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("e3", "e3-elliptical-cross-trainer", "E3 Elliptical", "Crosstrainer", ["c_cross"]),
  ellipt("e5", "e5-elliptical-cross-trainer", "E5 Elliptical", "Crosstrainer", ["c_cross"]),
  reihe("Crosstrainer", cardio)("arc-total", "arc-trainers/total-body-arc-trainer", "Total Body Arc Trainer", "Ganzkörper-Crosstrainer", ["c_arc"]),
  reihe("Crosstrainer", cardio)("arc-lower", "arc-trainers/lower-body-arc-trainer", "Lower Body Arc Trainer", "Unterkörper-Crosstrainer", ["c_arc"]),
  reihe("Treppensteiger", cardio)("powermill", "climbers/powermill-climber", "PowerMill Climber", "Treppensteiger · Stepper", ["c_treppe"]),

  bike("symbio-switch", "symbio-switchcycle-upright", "Symbio SwitchCycle", "Sitzergometer · Upright Bike", ["bike"]),
  bike("symbio-rec", "symbio-recumbent", "Symbio Recumbent Cycle", "Liegeergometer", ["bike"]),
  bike("integrity-plus-u", "integrity-lifecycle-commercial-upright-bike", "Integrity+ Lifecycle Upright Bike", "Sitzergometer", ["bike"]),
  bike("integrity-plus-r", "integrity-lifecycle-recumbent-bike", "Integrity+ Lifecycle Recumbent Bike", "Liegeergometer", ["bike"]),
  bike("integrity-u", "integrity-series-lifecycle%C2%AE-upright-exercise-bike", "Integrity Lifecycle Upright Bike", "Sitzergometer", ["bike"]),
  bike("integrity-r", "integrity-series-lifecycle%C2%AE-recumbent-bike", "Integrity Lifecycle Recumbent Bike", "Liegeergometer", ["bike"]),
  bike("aspire-u", "aspire-lifecycle-upright-exercise-bike", "Aspire Lifecycle Upright Bike", "Sitzergometer", ["bike"]),
  bike("aspire-r", "aspire-lifecycle-recumbent-exercise-bike", "Aspire Lifecycle Recumbent Bike", "Liegeergometer", ["bike"]),
  bike("atmos-u", "atmos-upright-bike", "Atmos Upright Bike", "Sitzergometer", ["bike"]),
  bike("atmos-r", "atmos-recumbent-bike", "Atmos Recumbent Bike", "Liegeergometer", ["bike"]),
  bike("club-u", "club-series-upright-lifecycle-exercise-bike", "Club Series+ Upright Lifecycle Bike", "Sitzergometer", ["bike"]),
  bike("club-r", "club-series-recumbent-lifecycle-exercise-bike", "Club Series+ Recumbent Lifecycle Bike", "Liegeergometer", ["bike"]),
  bike("c1", "c1-upright-lifecycle-exercise-bike", "C1 Lifecycle Upright Bike", "Sitzergometer", ["bike"]),
  bike("c3", "c3-upright-lifecycle-exercise-bike", "C3 Lifecycle Upright Bike", "Sitzergometer", ["bike"]),
  bike("rs1", "rs1-lifecycle-exercise-bike", "RS1 Lifecycle Recumbent Bike", "Liegeergometer", ["bike"]),
  bike("rs3", "rs3-lifecycle-exercise-bike", "RS3 Lifecycle Recumbent Bike", "Liegeergometer", ["bike"]),
  reihe("Ergometer", us)("pro1000", "cardio/bikes-indoor-cycles/pro1000-seated-upper-body", "PRO1000 Seated Upper Body", "Arm-Ergometer", ["c_armrad"]),
  cycle("ic3", "ic3-indoor-cycle", "IC3 Indoor Cycle", "Indoor Bike", ["bike"]),
  cycle("ic5", "ic5-indoor-cycle", "IC5 Indoor Cycle", "Indoor Bike", ["bike"]),
  cycle("ic6", "ic6-indoor-cycle", "IC6 Indoor Cycle", "Indoor Bike", ["bike"]),
  cycle("ic7", "ic7-indoor-cycle", "IC7 Indoor Cycle", "Indoor Bike", ["bike"]),
  row("heat", "heat-row", "Heat Row", "Ruderergometer", ["c_rudern"]),
  row("heat-perf", "heat-performance-row", "Heat Performance Row", "Ruderergometer", ["c_rudern"]),
  row("row-hx", "row-hx-trainer", "Row HX Trainer", "Ruderergometer", ["c_rudern"]),

  home("g2", "g2-home-gym", "G2 Home Gym", "Kraftstation", ["m_brustpresse", "zug_lat", "zug_unten"]),
  home("g4", "g4-home-gym", "G4 Home Gym", "Kraftstation mit Butterfly", ["m_brustpresse", "m_butterfly", "zug_lat", "zug_rudern", "zug_unten"]),
  home("g7", "g7-home-gym", "G7 Home Gym", "Kraftstation mit Doppelkabelzug", ["zug_doppelt"]),
];

/** Die persönliche Studioauswahl aus LF1. Gleiche Modell-IDs wie im
 * Ortsspeicher, unabhängig von Sortierung, Bild und Herstellerbezeichnung. */
export const STUDIO_LF1: readonly ModellKey[] = [
  "lf:ss-lp", "lf:ss-le", "lf:ss-lc", "lf:ss-slc", "lf:ss-ce", "lf:ss-gl",
  "lf:ss-haa", "lf:ss-had", "lf:ss-shb", "lf:ss-cp", "lf:ss-cpx", "lf:ss-fly",
  "lf:ss-sp", "lf:ss-lr", "lf:ss-adc", "lf:ss-bc", "lf:ss-tp", "lf:ss-ab",
  "lf:ss-tr", "lf:ss-be", "lf:splllp",
  "lf:pwr-2", "lf:pwr-4", "lf:pwr-lat", "lf:pwr-row", "lf:pwr-tri", "lf:pwr-cross",
  "lf:lbr-of", "lf:lbr-oi", "lf:lbr-om", "lf:sac", "lf:lbr-be", "lf:lrb-ab", "lf:lbr-lr",
  "lf:symbio-runner", "lf:integrity-plus-e", "lf:powermill", "lf:symbio-switch",
];

const nachKey = new Map<string, Modell>(LIFE_FITNESS.map((m) => [m.key, m]));
export function istModell(key: string): key is ModellKey {
  return nachKey.has(key);
}

export const modellBild = (m: Modell) => `/geraete/life-fitness/${m.key.slice(3)}.webp`;

/** Die Nummern entsprechen dem externen Bildkatalog LF1. Beim Erweitern
 * hinten anfügen, die Reihenfolge der ersten 147 Einträge bleibt fest. */
const nummern = new Map(LIFE_FITNESS.map((m, i) => [m.key, String(i + 1).padStart(3, "0")]));
export const katalogNr = (m: Modell): string => nummern.get(m.key)!;

export function ausBildkatalog(text: string): ModellKey[] | null {
  const tokens = text.trim().replace(/^LF1\s*:\s*/i, "").split(/[,;\s]+/);
  const keys = new Set<ModellKey>();
  for (const token of tokens) {
    if (!/^\d{1,3}$/.test(token)) return null;
    const modell = LIFE_FITNESS[Number(token) - 1];
    if (!modell) return null;
    keys.add(modell.key);
  }
  return [...keys];
}

const norm = (v: string) => v.toLowerCase().replace(/ß/g, "ss").replace(/([aou])e/g, "$1").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+]/g, "");

export function modellSuche(m: Modell, suche: string): boolean {
  const text = norm(["Life Fitness", katalogNr(m), m.gruppe, m.label, m.deutsch, m.code].join(" "));
  return suche.trim().split(/\s+/).every((wort) => text.includes(norm(wort)));
}

/** Nur die für eine Übung geeigneten Stationen freigeben. Ein Latzug ist
 * kein frei verstellbarer Kabelzug, eine Flachbank keine Schrägbank. */
const KABEL: Record<string, Funktion[]> = {
  lat_pulldown: ["zug_lat"],
  cable_row: ["zug_rudern"],
  cable_fly: ["zug_doppelt"],
  pushdown: ["zug_trizeps", "zug_oben", "zug_einfach", "zug_doppelt"],
  straight_arm_pulldown: ["zug_oben", "zug_einfach", "zug_doppelt"],
  cable_curl: ["zug_unten", "zug_einfach", "zug_doppelt"],
  cable_lateral: ["zug_unten", "zug_einfach", "zug_doppelt"],
  pull_through: ["zug_unten", "zug_einfach", "zug_doppelt"],
  face_pull_cable: ["zug_einfach", "zug_doppelt"],
  cable_chop: ["zug_oben", "zug_einfach", "zug_doppelt"],
  tri_cable_oh: ["zug_einfach", "zug_doppelt"],
};

export function erfuellt(anforderung: string, id: string, has: (k: string) => boolean): boolean {
  if (has(anforderung)) return true;
  if (anforderung === "cable") return (Object.hasOwn(KABEL, id) ? KABEL[id] : ["zug_einfach", "zug_doppelt"]).some(has);
  if (anforderung === "bench") {
    return has(["bench_incline", "incline_db", "chest_row_db", "incline_curl"].includes(id)
      ? "schraegbank" : "flachbank");
  }
  return false;
}

export function ortFunktionen(equip: readonly EquipKey[]): Set<string> {
  const keys = new Set<string>(equip);
  for (const key of equip) nachKey.get(key)?.funktionen.forEach((f) => keys.add(f));
  return keys;
}

/** Dieselbe Zuordnung für Modellsuche, Heute und die laufende Einheit. */
export function modelleFuer(ex: Pick<Exercise, "req" | "id">, equip: readonly EquipKey[]): Modell[] {
  const treffer: Modell[] = [];
  for (const k of equip) {
    const m = nachKey.get(k);
    if (!m) continue;
    const bietet = (f: string) => m.funktionen.some((t) => t === f);
    if (ex.req.some((req) => erfuellt(req, ex.id, bietet)) || (ex.id === "squat_bar" && bietet("m_rack")))
      treffer.push(m);
  }
  // Für Trizepsdrücken die dafür vorgesehene Station zuerst anbieten.
  if (ex.id === "pushdown") treffer.sort((a, b) =>
    Number(b.funktionen.includes("zug_trizeps")) - Number(a.funktionen.includes("zug_trizeps")));
  return treffer;
}

/** Eine manuelle Modellwahl gilt auch für das Bild und die Anleitung dieser Einheit. */
export function modelleImPlan(ex: Pick<Exercise, "req" | "id">, equip: readonly EquipKey[], modell?: ModellKey) {
  return modelleFuer(ex, modell ? [modell] : equip);
}

/** Kein zufälliges Beispielmodell für die Auswertung einer Leistung wählen. */
export function eindeutigesModell(ex: Pick<Exercise, "req" | "id">, equip: readonly EquipKey[]) {
  const modelle = modelleFuer(ex, equip);
  return modelle.length === 1 ? modelle[0].key : undefined;
}

/** Bei der ersten Studio-Auswahl kann die pauschale Ausstattung ersetzt
 * werden. Freie Gewichte, Bänder usw. bleiben davon unberührt. */
export const pauschal = (k: EquipKey) => k.startsWith("m_") || k === "cable" || k === "bench" || k === "bike";

/** Nur für den Abgleich der Ausstattung. Ähnliche Stationen ersetzen den
 * pauschalen Eintrag, schalten aber keine fremden Übungsanleitungen frei. */
export function durchModelleAbgedeckt(equip: readonly EquipKey[]) {
  const funktionen = ortFunktionen(equip.filter(istModell));
  const hat = (key: string) => funktionen.has(key);
  if (hat("m_linearpresse")) funktionen.add("m_beinpresse");
  if (hat("m_beinbeuger_sitzend") || hat("m_kniebeuger")) funktionen.add("m_beinbeuger");
  if (hat("m_dual_axis")) funktionen.add("m_brustpresse");
  if (hat("m_rueckenpresse")) funktionen.add("m_rueckenstrecker");
  if (hat("zug_rudern")) funktionen.add("m_rudern");
  if (hat("m_wadenpresse")) funktionen.add("m_waden");
  // Eine einzelne Spezialstation ersetzt weder eine verstellbare Bank noch
  // einen vollständigen Kabelzug. Auch eigene Kabelübungen berücksichtigen.
  if (hat("flachbank") && hat("schraegbank")) funktionen.add("bench");
  if (erfuellt("cable", "", hat) && Object.keys(KABEL).every((id) => erfuellt("cable", id, hat)))
    funktionen.add("cable");
  return (key: EquipKey) => pauschal(key) && hat(key);
}

export function ohneDoppelteGeraete(equip: readonly EquipKey[]): EquipKey[] {
  const abgedeckt = durchModelleAbgedeckt(equip);
  return equip.filter((k) => !abgedeckt(k));
}

export function mitModellen(equip: readonly EquipKey[], auswahl: readonly ModellKey[], ersetzen: boolean): EquipKey[] {
  const andere = equip.filter((k) => !istModell(k) && !(ersetzen && pauschal(k)));
  const ids = new Set(auswahl);
  return ohneDoppelteGeraete([...andere, ...LIFE_FITNESS.filter((m) => ids.has(m.key)).map((m) => m.key)]);
}

import { stressesInjury } from "@/lib/progression";
import type { Exercise, LastPerf } from "@/lib/types";
export { technikAnsage, technikFehler } from "@/lib/technikfehler";

/** Beobachtbare Merkmale für die Selbstkontrolle. Kein Rückschluss aus
 *  Wiederholungen oder Gewicht auf die tatsächlich ausgeführte Bewegung. */
const KONTROLLE: Record<string, string> = {
  leg_press:
    "Bleiben beide Fersen auf der Platte? Sobald sich dein Becken vom Polster löst, verkürze den Weg.",
  linear_leg_press:
    "Die Knie folgen den Fußspitzen. Driften sie nach innen, verringere die Last und drücke mit beiden Füßen gleichmäßig.",
  leg_extension:
    "Richte die Knie an der Drehachse aus. Die Rolle liegt am unteren Schienbein, knapp über dem Fuß.",
  leg_curl:
    "Richte die Knie an der Drehachse aus. Hebt sich deine Hüfte beim Beugen, nimm weniger Gewicht.",
  seated_leg_curl:
    "Die Rolle liegt knapp oberhalb der Fersen. Hebt sich dein Oberschenkel, prüfe das Polster und reduziere den Widerstand.",
  back_ext:
    "Beende das Aufrichten, wenn Beine und Oberkörper eine Linie bilden. Halte den Nacken in Verlängerung des Rückens.",
  seated_back_extension:
    "Lass das Becken am Sitz. Beende die Bewegung aufrecht, bevor du ins Hohlkreuz kommst.",
  pull_through:
    "Schiebe die Hüfte nach hinten. Am Ende stehst du aufrecht, ohne dich zurückzulehnen.",
  chest_press_machine:
    "Deine Handgelenke bleiben gerade über den Unterarmen. Ziehen die Schultern nach vorn, verkürze den Rückweg.",
  dual_axis_press:
    "Führe beide Griffe gleichmäßig. Stoppe vor dem Punkt, an dem die Schultern nach vorn rollen.",
  cable_fly:
    "Der Winkel im Ellbogen bleibt fast gleich. Verkürze den Bogen, wenn du vorn in der Schulter Zug spürst.",
  pec_deck:
    "Bleibt der Rücken an der Lehne? Öffne die Arme nur so weit, wie du die Schulterposition halten kannst.",
  shoulder_press_machine:
    "Bleiben die Rippen unten? Wenn du ins Hohlkreuz ausweichst, verringere den Widerstand.",
  cable_row:
    "Halte am Bauch kurz inne. Wenn du dazu den Oberkörper nach hinten werfen musst, nimm weniger Gewicht.",
  lat_pulldown:
    "Zieh die Stange vor dem Gesicht zur oberen Brust. Halte den Oberkörper ruhig und den Nacken lang.",
  straight_arm_pulldown:
    "Der Ellbogenwinkel bleibt gleich. Zieh nur so weit, wie du deine Rippen unten halten kannst.",
  cable_curl:
    "Die Ellbogen bleiben neben dem Rumpf. Wenn sie nach vorn wandern, verkürze den oberen Teil der Bewegung.",
  pushdown:
    "Oberarme und Schultern bleiben ruhig. Kannst du die Streckung kurz halten, ohne dich auf den Griff zu lehnen?",
  tri_cable_oh:
    "Halte die Oberarme neben dem Kopf. Ziehen die Rippen nach oben, verringere die Last.",
  cable_lateral:
    "Führe mit dem Ellbogen. Sobald die Schulter zum Ohr zieht, beende die Aufwärtsbewegung.",
  reverse_fly_machine:
    "Die Brust bleibt am Polster. Öffne die Arme nur so weit, wie der Nacken entspannt bleibt.",
  face_pull_cable:
    "Stell dich stabil hin. Führe die Hände seitlich am Gesicht vorbei, ohne den Kopf vorzuschieben.",
  cable_chop:
    "Lass Hüfte und Brustkorb gemeinsam drehen. Drehe die Füße bei Bedarf mit, damit die Knie frei folgen.",
  assisted_chin:
    "Das Kniepolster soll ruhig mitlaufen. Mehr Gegengewicht erleichtert den Klimmzug. Steige kontrolliert ab.",
  assisted_dip:
    "Halte die Schultern weg von den Ohren. Mehr Gegengewicht erleichtert den Dip. Steige kontrolliert ab.",
  seated_dip: "Bleibt das Gesäß auf dem Sitz? Wenn du abhebst, reduziere den Widerstand.",
  curl_machine:
    "Halte die Handgelenke gerade. Löse die Oberarme auch am Ende des Curls nicht vom Polster.",
  lateral_machine:
    "Die Schultern bleiben tief. Beende das Heben, bevor du mit dem Oberkörper Schwung holst.",
  glute_kickback:
    "Beide Hüftknochen zeigen nach vorn. Dreht sich dein Becken mit, wähle einen kürzeren Weg.",
  hip_adduction:
    "Die Polster liegen innen an den Oberschenkeln. Beginne nur so weit geöffnet, wie es ohne Ziehen in der Leiste geht.",
  hip_abduction:
    "Die Polster liegen außen an den Oberschenkeln. Öffne die Beine nur so weit, wie beide Sitzbeinhöcker belastet bleiben.",
  calf_extension:
    "Drücke gleichmäßig über beide Fußballen. Halte am Umkehrpunkt kurz inne, damit du nicht federst.",
  crunch_machine:
    "Kopf und Nacken folgen dem Oberkörper. Die Hände führen locker mit, statt an den Griffen zu ziehen.",
  torso_rotation:
    "Halte das Becken ruhig. Wähle einen kleinen, schmerzfreien Drehbereich und kehre langsam zur Mitte zurück.",
  decline_crunch:
    "Lass zwischen Kinn und Brust Platz. Hebe die Schulterblätter an, ohne am Kopf zu ziehen.",
  knee_raise:
    "Stütze dich aktiv ab. Warte vor der nächsten Wiederholung, bis deine Beine ruhig hängen.",
  block_bike:
    "Am tiefsten Punkt bleibt das Knie leicht gebeugt. Wenn dein Becken seitlich kippt, prüfe die Sattelhöhe.",
  block_c_lauf:
    "Wähle ein Tempo, bei dem du mittig auf dem Band bleibst und noch einen ganzen Satz sprechen kannst.",
  block_c_cross:
    "Die Knie folgen den Fußspitzen. Verringere das Tempo, wenn du dich an den Griffen hochziehen musst.",
  block_c_treppe:
    "Belaste die Stufen mit deinen Beinen. Stützt du viel Gewicht auf den Handlauf, senke das Tempo.",
  goblet:
    "Lass Ferse, Großzehenballen und Kleinzehenballen am Boden. Deine Knie folgen den Fußspitzen.",
  squat_bw:
    "Bleiben die Fersen am Boden? Wähle eine Tiefe, aus der du ohne Schwung wieder aufstehen kannst.",
  rdl_db:
    "Führe die Hanteln dicht an den Beinen. Stoppe das Absenken, bevor sich dein unterer Rücken rundet.",
  bench_db:
    "Über den Ellbogen bleiben die Handgelenke gerade. Senke beide Hanteln gleichmäßig und nur so tief wie angenehm.",
  row1: "Bleiben deine Schultern auf gleicher Höhe? Verkürze den Zug, bevor sich der Oberkörper aufdreht.",
  pushup:
    "Brust und Becken erreichen den tiefsten Punkt gleichzeitig. Wenn die Hüfte absinkt, stütze die Hände höher ab.",
  deadbug:
    "Wenn der untere Rücken abhebt, verkürze den Weg von Arm und Bein. Atme beim Strecken langsam aus.",
  birddog:
    "Das Becken bleibt waagerecht. Strecke die Ferse nach hinten, ohne das Bein über Hüfthöhe zu heben.",
  plank:
    "Atme ruhig weiter. Beende den Satz, sobald dein Becken absinkt oder du die Luft anhältst.",
  sideplank:
    "Stütze den Ellbogen direkt unter der Schulter ab. Beende den Satz, sobald die Hüfte absinkt.",
};

export function technikTipp(ex: Exercise): string {
  const konkret = !ex.custom && KONTROLLE[ex.id];
  if (konkret) return konkret;
  return ex.steps?.includes(ex.cue) ? "" : ex.cue;
}

/** Nur protokollierte Arbeitssätze derselben Übung zählen als Erfahrung.
 *  Schonung geht vor Leistung, die Hilfe bei Gegengewichten wirkt umgekehrt. */
export function hinweisHeute(
  ex: Exercise,
  last: LastPerf | null,
  rueckenSchonen: boolean,
): string | null {
  if (rueckenSchonen && stressesInjury(ex, "rücken"))
    return "Du schonst heute deinen Rücken. Wähle für diese Übung einen schonenderen Ersatz.";
  if (ex.pattern === "cardio" || ex.custom) return null;
  const saetze = last?.sets.filter((s) => !s.warmup && Number(s.reps) > 0) ?? [];
  const hilfe = ex.id === "assisted_chin" || ex.id === "assisted_dip";
  if (saetze.some((s) => s.rir === 0 || s.intensity === 5)) {
    const leichter = hilfe
      ? "Wähle bei Bedarf mehr Gegengewicht."
      : ex.unit === "Sek"
        ? "Halte heute kürzer und atme ruhig weiter."
        : "Lass heute ein bis zwei saubere Wiederholungen in Reserve.";
    return "Letztes Mal war ein Satz am Limit. " + leichter;
  }
  if (!saetze.length && ex.weighted)
    return "Noch keine Sätze gespeichert. Teste die Bewegung zuerst mit wenig Gewicht und lass zwei bis drei Wiederholungen in Reserve.";
  return null;
}

/**
 * Evidence-based training principles, in one place, so the engine, the coach
 * and the session builder all reason from the same current sports-science
 * consensus. Numbers are deliberately conservative midpoints of the recent
 * literature — see the citations in the comments.
 */

/**
 * Weekly hard sets per muscle (volume landmarks). Pelland et al. (PMID 41343037)
 * (67 studies, n≈2058): more volume → more growth with diminishing returns;
 * MEV ≈ 4–8, productive range ≈ 10–20, beyond ≈ 20–22 rarely adds and costs
 * recovery. We use the practical midpoints below.
 */
export const VOLUME_LANDMARKS = {
  /** Orientierungswert für die Volumenanzeige, keine Wirksamkeitsgrenze. */
  mev: 6,
  /** Orientierungswert für Muskelaufbau (ACSM 2026, PMID 41843416). */
  target: 10,
  /** Maximum adaptive volume — top of the productive range. */
  mav: 20,
  /** Beyond this is likely junk volume / overreaching. */
  mrv: 22,
} as const;

export type VolumeBucket = "low" | "maintain" | "optimal" | "high" | "excess";

/** Classify a muscle's weekly set count against the landmarks. */
export function volumeBucket(sets: number): VolumeBucket {
  const { mev, target, mav, mrv } = VOLUME_LANDMARKS;
  if (sets < mev) return "low";
  if (sets < target) return "maintain";
  if (sets <= mav) return "optimal";
  if (sets <= mrv) return "high";
  return "excess";
}

/**
 * Wochenziel: so viele Krafteinheiten je Woche. Daran messen sich
 * Wochenleiste, Serie („Wochen in Folge“), Mission, Wochen-Rückblick und der
 * Kontext für ATLAS — vorher stand die 3 an acht Stellen fest im Code.
 */
export const WOCHENZIEL = 3;

/**
 * Kompakter Prinzipien-Block für ATLAS (Plan und Chat). Hält die Vorschläge an
 * der aktuellen Studienlage fest. Er steht im festen, gecachten Teil des
 * System-Prompts und gilt für jeden Nutzer: nichts Persönliches (Geräte,
 * Verletzungen, Sportarten) gehört hier hinein — das kommt je Anfrage mit dem
 * Profil und den Trainingsdaten.
 */
export const TRAINING_PRINCIPLES = `Trainingsprinzipien, nach denen die App plant (Stand der Studienlage):
- Muskelaufbau: Etwa ${VOLUME_LANDMARKS.target} anspruchsvolle Sätze pro Muskel und Woche dienen als Orientierung. Auch weniger kann wirken. Der Zusatznutzen weiterer Sätze nimmt ab. Beachte Erholung und individuellen Fortschritt (ACSM 2026, Pelland et al.).
- Anstrengung: Ein bis drei saubere Wiederholungen in Reserve lassen. Muskelversagen ist keine Voraussetzung für Fortschritt (ACSM 2026).
- Progressive Überlastung als doppelte Progression: erst die Wiederholungen in der Spanne hochfahren, dann das Gewicht.
- Frequenz: Möglichst zweimal pro Woche die großen Muskelgruppen trainieren. Bei ein bis zwei Krafttagen Ganzkörper bevorzugen, Prioritäten zuerst. Ausgefallene Sätze nicht nachholen.
- Entlastung: Nur anbieten, wenn die aktuelle Lage sie ausdrücklich empfiehlt. Nach Pausen behutsam einsteigen. Ein einzelner müder Tag rechtfertigt nur eine leichtere Einheit.
- Pausen: Grundübungen 2 bis 3 Minuten, eingelenkige Übungen und Rumpf kürzer (60 bis 90 Sekunden).
- Gedehnte Position: Übungen, die den Muskel unter Last in der Dehnung fordern, sind nach neuerer Evidenz im Vorteil.
- Ausdauer und Kraft: hartes Ausdauertraining (Rad, Lauf, Intervalle) bremst die Beinkraft, vor allem in den 24 Stunden davor. Nach einer harten Ausdauer-Einheit die Beine leichter nehmen oder den Oberkörper vorziehen.
- Empfindlicher Rücken: nicht dauerhaft meiden, sondern kontrolliert und steigend belasten, mit neutraler Wirbelsäule und moderatem Einstieg; schwere Hüftbeugen und belastete Beugung bewusst dosieren (JOSPT 2024).
- Erfahrung: Anfänger starten mit wenigen Sätzen und üben die Technik. Bei Stillstand erst Trainingsrhythmus, Technik und Erholung prüfen. Nur bei guter Erholung mehr Volumen testen.
- Autoregulation: Last und Sätze nach Tagesform und RIR steuern statt nach starren Prozenten (Netzwerk-Metaanalyse 2025).`;

/**
 * ATLAS' Reaktion auf einen eben beendeten Satz: EINE kurze Ansage mit Blick
 * auf die ganze Einheit (Transkript), dazu höchstens EIN Eingriff. Die
 * Oberfläche zeigt den nächsten Schritt sofort. Die Antwort kann eine
 * Erklärung ergänzen. Auch ohne Netzwerk bleibt die Empfehlung sichtbar.
 */

export interface CoachReactAdjustment {
  /** weight = nächster offener Satz auf `value` kg; rest = Pause +`value` s. */
  kind: "weight" | "rest";
  value: number;
}

export interface CoachReact {
  say: string;
  adjustment?: CoachReactAdjustment;
}

/** Form der Antwort (`output_config.format`). `adjustment` ist Pflichtfeld
 *  und darf `null` sein: das Modell entscheidet so ausdrücklich, ob es
 *  eingreift, statt ein Feld nur wegzulassen. */
export const COACH_REACT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    say: {
      type: "string",
      description: "Die Ansage: höchstens zwei kurze Sätze, Du-Form.",
    },
    adjustment: {
      anyOf: [
        {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["weight", "rest"] },
            value: {
              type: "number",
              description: "Bei weight: das neue Gewicht in kg. Bei rest: zusätzliche Pause in Sekunden.",
            },
          },
          required: ["kind", "value"],
          additionalProperties: false,
        },
        { type: "null" },
      ],
      description: "Der Eingriff, oder null, wenn keiner nötig ist.",
    },
  },
  required: ["say", "adjustment"],
  additionalProperties: false,
};

/** Regeln für die Satz-Reaktion — veränderlicher System-Block NACH dem
 *  gecachten Präfix (Persona + Prinzipien + Katalog). */
export const LIVE_RULES = [
  "Du begleitest gerade eine laufende Einheit. Die Nachricht ist das Transkript: Plan, alle bisherigen Sätze, Tagesform und unter „AKTUELL“ der eben beendete Satz. Antworte auf diesen Satz, mit Blick auf den ganzen Verlauf.",
  "Jede Zahl im Transkript trägt ihre Einheit. „80 kg × 12 Wdh“ heißt: 80 Kilo bewegt, 12 Wiederholungen geschafft. Übernimm die Zahlen, wie sie dastehen. Hohe Wiederholungszahlen sind bei leichtem Gewicht und Eigengewicht normal: 40 Wdh sind 40 Wdh.",
  "Gib nur bei passenden Daten einen konkreten Technikhinweis aus dem Katalog. Du kannst die Ausführung nicht sehen. Gewichte müssen auf die Gewichtsstufe am Ort passen.",
  "RIR heißt „Reps in Reserve“: wie viele Wiederholungen nach dem Satz noch möglich gewesen wären. „12 Wdh, RIR 1“ ist ein harter, guter Satz.",
  "say ist deine Ansage. Sie steht in der Pause in einer kleinen Sprechblase und wird auf Wunsch vorgelesen, darum höchstens zwei kurze Sätze. Du kannst dich auf frühere Sätze oder Übungen der Einheit beziehen.",
  "Die App zeigt Gewicht und Wiederholungsziel separat. Gib in say nur eine Erklärung oder einen Technikhinweis. Keine eigene Vorgabe zu Gewicht oder Wiederholungszahl.",
  "Die Einheit darf länger dauern. Respektiere freiwillige Zusatzsätze. Keine Zeitwarnungen, kein Drängen und keine Kürzungen aus Zeitgründen. Richte Pausen nach Anstrengung und Erholung.",
  "Maßgeblich sind die aktuellen Einträge inklusive aller Korrekturen und ergänzten Übungen. Beziehe deren Belastung ein. Halte die Rückmeldung unter 110 Zeichen.",
  "adjustment bleibt null, solange die Zahlen keinen Eingriff begründen. weight ändert nur den nächsten offenen Satz dieser Übung um eine Gewichtsstufe. Steigere nur bei erreichtem oberen Wiederholungsziel und RIR ab 3, maximal 10 Prozent. Bei Überlastung eher reduzieren. rest verlängert die laufende Pause um 15 bis 120 Sekunden.",
].join("\n\n");

const cap = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

/** Serverseitige Härtung: Ansage gekappt, Eingriff nur in sicheren Grenzen. */
export function sanitizeCoachReact(input: unknown): CoachReact | null {
  if (!input || typeof input !== "object") return null;
  const src = input as { say?: unknown; adjustment?: unknown };
  const say = cap(src.say, 220);
  if (!say) return null;
  // Bei einer Zeitmahnung bleibt die lokale Trainingsrückmeldung sichtbar.
  // Sekundenangaben zur Technik und Erholung sind weiterhin erlaubt.
  if (/zeitkritisch|zeitdruck|zeitbudget|zeitfenster|aus zeitgründen|zeit (?:wird|ist) knapp|zeit (?:drängt|läuft (?:dir )?davon)|beeil dich|du (?:liegst|bist) (?:hinter|über) (?:dem |deinem )?zeitplan/i.test(say))
    return null;
  let adjustment: CoachReactAdjustment | undefined;
  const adj = src.adjustment as { kind?: unknown; value?: unknown } | undefined;
  if (adj && typeof adj === "object") {
    const value = Number(adj.value);
    if (adj.kind === "weight" && Number.isFinite(value) && value >= 1 && value <= 300) {
      adjustment = { kind: "weight", value: Math.round(value * 4) / 4 };
    } else if (adj.kind === "rest" && Number.isFinite(value) && value >= 15 && value <= 120) {
      adjustment = { kind: "rest", value: Math.round(value) };
    }
  }
  return { say, adjustment };
}

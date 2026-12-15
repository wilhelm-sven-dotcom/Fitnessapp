/**
 * Diktat oder Tastatureingabe für genau einen Kraftsatz. Nur eine vollständige,
 * eindeutige Angabe wird zur Vorschau. Korrekturen und weitere Zahlen im selben
 * Satz nicht erraten. Nur die bestätigten Zahlen verlassen das Eingabefeld.
 */
export interface DiktatWerte {
  reps: string;
  weight: string;
}

const einer = [
  "null",
  "eins",
  "zwei",
  "drei",
  "vier",
  "fuenf",
  "sechs",
  "sieben",
  "acht",
  "neun",
  "zehn",
  "elf",
  "zwoelf",
  "dreizehn",
  "vierzehn",
  "fuenfzehn",
  "sechzehn",
  "siebzehn",
  "achtzehn",
  "neunzehn",
];
const zehner = [
  "zwanzig",
  "dreissig",
  "vierzig",
  "fuenfzig",
  "sechzig",
  "siebzig",
  "achtzig",
  "neunzig",
];

function bisNeunundneunzig(wort: string): number | null {
  if (wort === "ein" || wort === "eine") return 1;
  if (wort === "zwo") return 2;
  const n = einer.indexOf(wort);
  if (n >= 0) return n;
  const [a, b, rest] = wort.split("und");
  if (rest != null) return null;
  const z = zehner.indexOf(b ?? a);
  if (z < 0) return null;
  const e = b == null ? 0 : a === "ein" ? 1 : einer.indexOf(a);
  if (b != null && (e < 1 || e > 9)) return null;
  return 10 * (z + 2) + e;
}

function zahlwort(wort: string): number | null {
  const [a, b, rest] = wort.split("hundert");
  if (rest != null) return null;
  if (b == null) return bisNeunundneunzig(a);
  const h = a === "" || a === "ein" ? 1 : einer.indexOf(a);
  const n = b === "" ? 0 : bisNeunundneunzig(b);
  if (h < 1 || h > 9 || n == null) return null;
  return 100 * h + n;
}

// Bewusst kein „10 × 60“ ohne Einheit. Die Reihenfolge wäre mehrdeutig.
const repsZuerst = /^(\d{1,3}) (?:wdh(?: mit)?|mit|mal(?: mit)?) (\d{1,3}(?:\.\d{1,2})?) kg$/;
const kgZuerst =
  /^(?:mit )?(\d{1,3}(?:\.\d{1,2})?) kg (?:(?:und|fuer|mit) )?(?:(\d{1,3}) (?:wdh|mal)|mal (\d{1,3}))$/;

export function satzDiktat(
  text: string,
  gewichtNoetig: boolean,
  jeHantel = false,
): DiktatWerte | null {
  if (!text || text.length > 120) return null;
  let satz = text
    .trim()
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ü/g, "ue")
    .replace(/ö/g, "oe")
    .replace(/[.!]$/, "")
    .replace(/(\d)[.,]\s*(\d)/g, "$1.$2")
    .replace(/([a-z])[.,]/g, "$1 ")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/×/g, " mal ")
    .replace(/([a-z]+)mal\b/g, "$1 mal")
    .replace(/\b(?:wiederholung(?:en)?|reps?|stueck)\b/g, "wdh")
    .replace(/\b(?:kilogramm|kilos?)\b/g, "kg")
    .replace(/\bx\b/g, "mal")
    .replace(/[a-z]+/g, (wort) => String(zahlwort(wort) ?? wort))
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(\d) (?:komma|punkt) (\d) (\d)\b/g, "$1.$2$3")
    .replace(/(\d) (?:komma|punkt) (\d)/g, "$1.$2");
  if (jeHantel) satz = satz.replace(/ kg (?:je|pro) hantel\b/, " kg");
  const a = repsZuerst.exec(satz);
  const b = kgZuerst.exec(satz);
  const ohne = !gewichtNoetig && /^(\d{1,3}) (?:wdh|mal)$/.exec(satz);
  const reps = a?.[1] ?? b?.[2] ?? b?.[3] ?? (ohne && ohne[1]);
  const kg = a?.[2] ?? b?.[1];
  if (!reps || Number(reps) < 1 || (kg != null && Number(kg) <= 0)) return null;
  return { reps: String(Number(reps)), weight: kg != null ? String(Number(kg)) : "" };
}

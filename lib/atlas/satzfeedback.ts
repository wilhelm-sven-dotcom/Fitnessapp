import { firstOpenWorkSet, ohneGewichtsTipp, workSetNo, type ActiveSessionState } from "@/lib/active-session";
import { steigerungVertagen } from "@/lib/atlas/gewichtstipps";
import { persoenlicherAbfall, type SatzVergleich } from "@/lib/atlas/satzvergleich";
import { fmtGewicht } from "@/lib/format";
import { liveCoachGewicht, stufeHoch, stufeRunter } from "@/lib/progression";
import { isFilled } from "@/lib/stats";
import type { Exercise, SetEntry } from "@/lib/types";

export interface SatzFeedback {
  text: string;
  /** Gewicht für genau den nächsten offenen Arbeitssatz. */
  vorschlag?: number;
  /** Option für dieselbe laufende Pause. Erst nach Bestätigung verlängern. */
  pausePlus?: 30;
  ziel?: { index: number; kg: number };
}

/** Sofort aus den gespeicherten Werten berechnen, auch nach Korrektur oder
 * Neuladen. Bei Lücken und beim Stationswechsel keine fremde Last ändern. */
export function satzFeedback(
  ex: Exercise,
  sets: SetEntry[],
  index: number,
  stufe: number,
  opts: { schonen: boolean; pruefung: boolean; wechsel: boolean; rekord: boolean; vergleich?: SatzVergleich },
): SatzFeedback | null {
  const s = sets[index];
  if (!s || s.warmup || !isFilled(s) || ex.pattern === "cardio") return null;
  const n = Number(s.reps);
  const zuWenig = n < ex.repLow;
  const oben = n >= ex.repHigh;
  const limit = s.rir === 0 || s.intensity === 5;
  const wert = n + (ex.unit === "Sek" ? " s" : " Wdh.");
  const einheit = ex.unit === "Sek" ? "s" : "Wdh.";
  const bilanz = zuWenig ? `Unter dem Ziel von ${ex.repLow} ${einheit}` :
    n > ex.repHigh ? `Über dem Ziel von ${ex.repHigh} ${einheit}` : `${wert} im Zielbereich.`;
  if (opts.pruefung) return { text: limit ? "Am Limit. Erhole dich vor dem nächsten Versuch." : `${wert} für den Krafttest erfasst.` };
  if (ex.unit === "Sek")
    return { text: limit ? "Am Limit. Verkürze bei Bedarf die Haltezeit." : bilanz };
  if (ex.id === "assisted_chin" || ex.id === "assisted_dip")
    return { text: limit || zuWenig ? "Mehr Gegengewicht erleichtert die Bewegung." : bilanz };

  const last = Number(s.weight);
  const next = firstOpenWorkSet(sets);
  const kg = Number(sets[next]?.weight || s.weight);
  const ziel = ex.weighted && ex.unit === "Wdh" && next === index + 1 && !opts.wechsel &&
    !sets.slice(next).some(isFilled) && Number.isFinite(kg) && kg > 0 &&
    Number.isFinite(last) && last > 0 ? { index: next, kg } : undefined;
  const abfall = ziel && !opts.schonen && opts.vergleich
    ? persoenlicherAbfall(ex, sets, index, opts.vergleich)
    : undefined;
  const leichter = !!abfall || limit || (zuWenig && (s.rir == null || s.rir <= 1));
  const schwerer = !opts.schonen && oben && s.rir != null && s.rir >= 3;
  const kandidat = leichter ? stufeRunter(last, stufe) : schwerer ? stufeHoch(last, stufe) : last;
  const schritt = ziel && liveCoachGewicht(last, kandidat, stufe);
  // Bei großen Hantelsprüngen erst die Ausführung festigen. Bereits
  // eingestellte leichtere Folgesätze bei Erschöpfung respektieren.
  const reduzieren = ziel && schritt && leichter && schritt < last && schritt < ziel.kg ? schritt : undefined;
  if (abfall) return { ziel, text: abfall, vorschlag: reduzieren, pausePlus: 30 };
  if (reduzieren) {
    return { ziel, vorschlag: reduzieren,
      text: limit ? "Keine Reserve mehr. Versuche eine Stufe weniger." : "Unter dem Ziel. Probiere eine Stufe weniger." };
  }
  if (ziel && schritt && schwerer && schritt > last && ziel.kg >= last && opts.vergleich &&
      steigerungVertagen(ex, sets, index, schritt, opts.vergleich)) {
    return { ziel, text: `Zweimal blieb nach dieser Steigerung das Ziel mit Reserve außer Reichweite. Bleib bei ${fmtGewicht(last)} kg.`,
      ...(ziel.kg > last && { vorschlag: last }) };
  }
  if (ziel && schritt && schwerer && schritt <= last * 1.1 && ziel.kg >= last && schritt !== ziel.kg) {
    return { ziel, vorschlag: schritt,
      text: `${s.rir} in Reserve. Bei stabiler Technik steigern.` };
  }
  if (ziel && ziel.kg > last && !schwerer && Math.abs(last / stufe - Math.round(last / stufe)) < 1e-8)
    return { ziel, vorschlag: last, text: limit ? "Am Limit. Nimm kein höheres Gewicht." :
      `Bleib zunächst bei ${fmtGewicht(last)} kg.` };
  if (limit) return { ziel, text: "Am Limit. Nimm dir Zeit zur Erholung." };
  if (opts.schonen) return { ziel, text: "Heute ruhig trainieren und Kraft in Reserve lassen." };
  if (opts.rekord) return { ziel, text: `Neuer Bestwert mit ${wert}!` };
  if (ziel && !zuWenig && s.rir != null && s.rir <= 2 && ziel.kg === last)
    return { ziel, text: `Ziel erreicht. Bleib bei ${fmtGewicht(last)} kg.` };
  if (!oben && (s.rir ?? 0) >= 3 && next >= 0)
    return { ziel, text: "Du hast Reserve. Versuche eine weitere kontrollierte Wiederholung." };
  return { ziel, text: bilanz };
}

/** Eine Übernahme ändert nur den angezeigten Folgesatz. Die Uhr, alle
 * bisherigen Einträge und spätere Zielgewichte bleiben unangetastet. */
export function folgeGewicht(
  st: ActiveSessionState, id: string, index: number, kg: number, atlas = false,
): ActiveSessionState {
  const saetze = st.entries[id];
  if (st.phase !== "exercise" || st.session.items[st.currentIndex]?.id !== id ||
      st.session.variant === "exam" || !Number.isFinite(kg) || kg <= 0 ||
      !saetze?.[index] || firstOpenWorkSet(saetze) !== index || index < 1 ||
      saetze[index - 1].warmup || !isFilled(saetze[index - 1]) ||
      (st.rest && (st.rest.itemId !== id || st.rest.setIdx !== index - 1))) return st;
  const neu = saetze.slice();
  neu[index] = { ...saetze[index], weight: String(kg) };
  st = ohneGewichtsTipp(st, id, index);
  if (atlas && !st.backSafe && !st.session.supersatz?.includes(id) &&
      (!st.session.variant || st.session.variant === "normal")) {
    const ausgang = saetze[index - 1];
    const it = st.session.items[st.currentIndex];
    const tipp = {
      satz: workSetNo(saetze, index), von: Number(ausgang.weight), wdh: Number(ausgang.reps),
      reserve: ausgang.rir, auf: kg, min: it.repLow, max: it.repHigh,
    };
    const alt = st.gewichtTipps?.[id];
    st = { ...st, gewichtTipps: { ...st.gewichtTipps, [id]: [...(Array.isArray(alt) ? alt : []), tipp] } };
  }
  return { ...st, entries: { ...st.entries, [id]: neu } };
}

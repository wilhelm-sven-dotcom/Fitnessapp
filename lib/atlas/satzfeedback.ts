import { firstOpenWorkSet, ohneGewichtsTipp, workSetNo, type ActiveSessionState } from "@/lib/active-session";
import { ausgefuehrteTipps, steigerungVertagen } from "@/lib/atlas/gewichtstipps";
import { persoenlicherAbfall, type SatzVergleich } from "@/lib/atlas/satzvergleich";
import { fmtGewicht } from "@/lib/format";
import { liveCoachGewicht, presc, stufeHoch, stufeRunter } from "@/lib/progression";
import { isFilled } from "@/lib/stats";
import type { Exercise, GewichtsTipp, SetEntry } from "@/lib/types";

export interface GewichtsSchritt {
  richtung: "Erhöhen" | "Senken" | "Halten";
  kg: number;
  wdh: number;
  wann: "satz" | "rueckkehr" | "training";
}

export interface SatzFeedback {
  text: string;
  /** Empfehlung für die Anzeige. Eine Änderung ist erst nach Bestätigung wirksam. */
  schritt?: GewichtsSchritt;
  vorschlag?: number;
  pausePlus?: 30;
  /** Tatsächlich eingestellter nächster Satz, auch wenn der Tipp abweicht. */
  ziel?: { index: number; kg: number; wdh: number };
}

function richtung(von: number, auf: number): GewichtsSchritt["richtung"] {
  return auf > von ? "Erhöhen" : auf < von ? "Senken" : "Halten";
}

/** Sofort aus den gespeicherten Werten berechnen, auch nach Korrektur oder
 * Neuladen. Bei Lücken und beim Stationswechsel keine fremde Last ändern. */
export function satzFeedback(
  ex: Exercise,
  sets: SetEntry[],
  index: number,
  stufe: number,
  opts: { schonen: boolean; pruefung: boolean; wechsel: boolean; rekord: boolean;
    vergleich?: SatzVergleich; tipps?: GewichtsTipp[] },
): SatzFeedback | null {
  const s = sets[index];
  if (!s || s.warmup || !isFilled(s) || ex.pattern === "cardio") return null;
  const n = Number(s.reps);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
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
    return { text: limit || zuWenig ? "Mehr Gegengewicht erleichtert die Bewegung." :
      oben && !opts.schonen && (s.rir ?? 0) >= 3 ? "Bei sauberer Technik etwas weniger Gegengewicht wählen." :
        "Gegengewicht beibehalten. Bewege dich kontrolliert." };

  const last = Number(s.weight);
  const next = firstOpenWorkSet(sets);
  if (!ex.weighted || ex.unit !== "Wdh") {
    if (limit) return { text: "Am Limit. Erhole dich und lass beim nächsten Satz Reserve." };
    if (opts.schonen) return { text: "Heute ruhig trainieren und Kraft in Reserve lassen." };
    if (!oben && (s.rir ?? 0) >= 3 && next >= 0 && !opts.wechsel)
      return { text: "Du hast Reserve. Versuche eine weitere kontrollierte Wiederholung." };
    return { text: opts.rekord ? `Neuer Bestwert mit ${wert}!` : bilanz };
  }
  if (!Number.isFinite(last) || last <= 0)
    return { text: "Trage das Gewicht über „Korrigieren“ ein, damit ich dir eine Last empfehlen kann." };
  if (next < 0) {
    // Gleiche Auswertung wie beim nächsten Trainingsstart. Mit wechselnden
    // Lasten gilt das am häufigsten bewegte Gewicht, nicht nur der letzte Satz.
    const plan = presc(ex, { sets }, { step: stufe, cap: opts.schonen });
    if (!plan.suggestedWeight) return { text: "Übung geschafft. Wähle beim nächsten Mal ein gut kontrollierbares Gewicht." };
    const kg = plan.suggestedWeight;
    const trend = plan.reason === "up" ? "Erhöhen" : plan.reason === "down" ? "Senken" : "Halten";
    const text = opts.schonen ? "Bleib beim nächsten Einstieg vorsichtig." :
      trend === "Erhöhen" ? "Deine Sätze sprechen für eine Stufe mehr." :
      trend === "Senken" ? "Starte leichter und lass etwas Reserve." :
      limit ? "Erhole dich gut. Lass beim nächsten Mal Reserve." :
      opts.rekord ? "Neuer Bestwert! Festige die Leistung." :
      plan.reason === "rep" ? "Baue zuerst die Wiederholungen aus." : "Festige die Technik mit dieser Last.";
    return { text, schritt: { richtung: trend, kg, wdh: Number(plan.r), wann: "training" } };
  }
  if (next !== index + 1 || sets.slice(next).some(isFilled))
    return { text: "Prüfe zuerst die offenen Sätze dieser Übung." };
  const kg = Number(sets[next].weight || s.weight);
  if (!Number.isFinite(kg) || kg <= 0) return { text: "Prüfe das Gewicht für den nächsten Satz." };

  const abfall = !opts.wechsel && !opts.schonen && opts.vergleich
    ? persoenlicherAbfall(ex, sets, index, opts.vergleich) : undefined;
  const leichter = !!abfall || limit || (zuWenig && (s.rir == null || s.rir <= 1));
  const schwerer = !opts.schonen && oben && s.rir != null && s.rir >= 3 && s.rir <= 4;
  const stufeMehr = stufeHoch(last, stufe);
  const schritt = liveCoachGewicht(last, leichter ? stufeRunter(last, stufe) : stufeMehr, stufe);
  const lastPasst = Math.abs(last / stufe - Math.round(last / stufe)) < 1e-8;

  // Die Zahl im Eingabefeld beschreibt immer die eingestellte Last.
  // Wird der Tipp übernommen, ergibt dieselbe Rechnung das empfohlene Ziel.
  function wdhFuer(gewicht: number) {
    if (opts.schonen || leichter || gewicht > last) return ex.repLow;
    const plus = (s.rir ?? 0) >= 3 && gewicht === last ? 1 : 0;
    return Math.max(ex.repLow, Math.min(ex.repHigh, n + plus));
  }
  function tipp(auf: number, text: string): SatzFeedback {
    return {
      text,
      schritt: { richtung: richtung(last, auf), kg: auf, wdh: wdhFuer(auf),
        wann: opts.wechsel ? "rueckkehr" : "satz" },
      ...(!opts.wechsel && { ziel: { index: next, kg, wdh: wdhFuer(kg) } }),
      ...(!opts.wechsel && auf !== kg && { vorschlag: auf }),
      ...(abfall && { pausePlus: 30 as const }),
    };
  }
  // Ein schon niedriger eingestelltes Gewicht nie eigenmächtig erhöhen.
  if (leichter) {
    const weniger = schritt && schritt < last ? schritt : last;
    const auf = Math.min(kg, weniger);
    if (auf === last && !lastPasst && kg !== last)
      return { text: "Keine passende niedrigere Stufe. Prüfe die Einstellung und erhole dich." };
    return tipp(auf, abfall ?? (auf === last ? "Kleinste Stufe. Pausiere bei Bedarf länger." :
      limit ? "Am Limit. Lass im nächsten Satz etwas Reserve." : `Unter dem Ziel von ${ex.repLow} Wdh. Starte leichter.`));
  }
  // Eine Übernahme ändert nur den unmittelbaren Folgesatz. Ist der
  // erfolgreich und danach noch die alte Vorbelegung offen, darf der
  // Nutzer das neue Gewicht ausdrücklich für einen weiteren Satz wählen.
  const gesteigert = ausgefuehrteTipps(opts.tipps, sets).find(t =>
    t.satz === workSetNo(sets, index) && t.auf > t.von && t.auf === last);
  if (gesteigert && (kg === gesteigert.von || kg === last) && !opts.schonen && lastPasst &&
      !zuWenig && (s.rir ?? 0) >= 2)
    return tipp(last, "Die Steigerung hat geklappt. Bleib bei dieser Last.");
  if (kg < last) return tipp(kg, "Der nächste Satz ist bereits leichter eingestellt.");
  if (schwerer && schritt && schritt <= last * 1.1) {
    if (opts.vergleich && steigerungVertagen(ex, sets, index, schritt, opts.vergleich)) {
      if (!lastPasst && kg !== last) return { text: "Prüfe die Gewichtsstufe. Steigere heute nicht." };
      return tipp(last, `Zweimal war die Steigerung zu viel. Bleib bei ${fmtGewicht(last)} kg.`);
    }
    return tipp(schritt, `${s.rir} in Reserve. Nur bei sauberer Technik steigern.`);
  }
  if (kg !== last && !lastPasst) return { text: "Prüfe die Gewichtsstufe. Steigere heute nicht." };
  if (opts.schonen) return tipp(last, "Heute ruhig trainieren und Reserve lassen.");
  if (schwerer) return tipp(last, "Die nächste Gewichtsstufe wäre ein zu großer Sprung.");
  if (s.rir == null) return tipp(last, oben ? "Noch 3 oder mehr möglich? Gib deine Reserve an." :
    "Gib deine Reserve an, damit ich die Last prüfen kann.");
  if (zuWenig) return tipp(last, "Du hast noch Reserve. Versuche die Untergrenze.");
  if (oben) return tipp(last, "Ziel erreicht. Halte die Technik stabil.");
  if (s.rir >= 3) return tipp(last, "Versuche eine saubere Wiederholung mehr.");
  if (opts.rekord) return tipp(last, "Neuer Bestwert! Festige die Leistung.");
  return tipp(last, s.rir === 1 ? "Noch eine in Reserve. Bleib bei sauberer Technik." :
    "Zwei in Reserve. Wiederhole den Satz.");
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

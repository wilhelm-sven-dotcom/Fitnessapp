/** Ausschließlich für die laufende Einheit, ohne Bezug zum gespeicherten
 * Trainingsverlauf. Ein Puls allein sagt nicht, ob der nächste Satz sicher ist. */
export type Pulswert = { bpm: number; zeit: number; quelle: "uhr" | "sensor"; pauseId?: string };
export type Atmung = "ruhig" | "schwer";

// Plausibilität der Eingabe, keine Trainingszone.
const gueltig = (bpm: number) => Number.isInteger(bpm) && bpm >= 20 && bpm <= 260;

export function uhrPuls(text: string): number | undefined {
  const n = Number(text);
  return /^\d{2,3}$/.test(text.trim()) && gueltig(n) ? n : undefined;
}

/** Bluetooth SIG Heart Rate Measurement (0x2A37). Kontaktverlust und
 * unvollständige Pakete ergeben keinen verwertbaren Puls. */
export function sensorPuls(wert?: DataView | null): number | undefined {
  if (!wert || wert.byteLength < 2) return;
  const flags = wert.getUint8(0);
  if ((flags & 4) && !(flags & 2)) return;
  const breit = flags & 1;
  const laenge = (breit ? 3 : 2) + (flags & 8 ? 2 : 0);
  if (wert.byteLength < laenge) return;
  if ((flags & 16) && (wert.byteLength - laenge < 2 || (wert.byteLength - laenge) % 2)) return;
  const bpm = breit ? wert.getUint16(1, true) : wert.getUint8(1);
  return gueltig(bpm) ? bpm : undefined;
}

export function pulsFrist(wert: Pulswert) {
  return wert.zeit + (wert.quelle === "sensor" ? 10_000 : 35_000);
}

export function aktuellerPuls(werte: Pulswert[], jetzt: number) {
  const wert = werte.at(-1);
  if (wert && gueltig(wert.bpm) && wert.zeit <= jetzt && pulsFrist(wert) > jetzt) return wert;
}

export function mitPuls(werte: Pulswert[], neu: Pulswert): Pulswert[] {
  // Höchstens eine Messung pro Sekunde. Nach einem Verbindungsabbruch,
  // Zeitrücksprung oder Stationswechsel beginnt ein neuer Vergleich.
  const alt = werte.at(-1);
  if (!alt || alt.quelle !== neu.quelle || alt.pauseId !== neu.pauseId || !neu.pauseId ||
      alt.zeit > neu.zeit || (neu.quelle === "sensor" && neu.zeit >= pulsFrist(alt))) return [neu];
  return [...werte.filter(w => neu.zeit - w.zeit <= 90_000 &&
    Math.floor(w.zeit / 1000) !== Math.floor(neu.zeit / 1000)), neu];
}

/** Für den Sensor glättet der Median über mehrere Messungen einzelne
 * Ausreißer. Für die Uhr genügen zwei bewusst übernommene Ablesungen. */
function gruppe(werte: Pulswert[]) {
  if (werte.length < 3) return;
  const sortiert = werte.map(w => w.bpm).sort((a, b) => a - b);
  const i = Math.floor(sortiert.length / 2);
  return { bpm: Math.round((sortiert[i] + sortiert[sortiert.length - i - 1]) / 2), zeit: werte[i].zeit };
}

export function pulsVerlauf(werte: Pulswert[], pauseId: string | undefined, jetzt: number) {
  const wert = aktuellerPuls(werte, jetzt);
  if (!wert || !pauseId || wert.pauseId !== pauseId) return;
  const reihe = werte.filter(w => w.pauseId === pauseId && w.quelle === wert.quelle &&
    gueltig(w.bpm) && w.zeit <= wert.zeit && w.zeit >= wert.zeit - 90_000);
  const davor = reihe.filter(w => wert.zeit - w.zeit >= 20_000);
  const von = wert.quelle === "uhr" ? davor.at(-1) : gruppe(davor.slice(0, 5));
  const bis = wert.quelle === "uhr" ? wert : gruppe(reihe.filter(w => wert.zeit - w.zeit <= 6000).slice(-5));
  if (!von || !bis) return;
  const delta = bis.bpm - von.bpm;
  // Kleine Schwankungen im Vergleich zu den eigenen Messungen ausblenden.
  const trend = Math.abs(delta) <= Math.max(3, von.bpm * 0.04) ? "ähnlich" : delta < 0 ? "fällt" : "steigt";
  return { trend, von: von.bpm, bis: bis.bpm, sek: Math.round((bis.zeit - von.zeit) / 1000) } as const;
}

export function erholungsTipp(atmung: Atmung | undefined, verlauf: ReturnType<typeof pulsVerlauf>, rest: number, schonen = false) {
  if (atmung === "schwer") {
    return rest > 30 ? "Nutze die Pause, bis du wieder ruhig atmest. Nimm dir bei Bedarf mehr Zeit."
      : "Noch außer Atem? Nimm dir 30 Sekunden mehr und prüfe dann erneut, wie es dir geht.";
  }
  if (verlauf?.trend === "steigt") {
    return rest > 30 ? "Dein Puls steigt noch. Nutze die Pause und prüfe später erneut dein Gefühl."
      : "Dein Puls steigt noch. Nimm dir im Zweifel 30 Sekunden mehr und prüfe, wie du dich fühlst.";
  }
  if (atmung === "ruhig" && verlauf?.trend === "fällt")
    return "Ruhige Atmung und sinkender Puls sprechen für Erholung. Starte erst, wenn du dich bereit fühlst.";
  if (atmung === "ruhig") return "Du atmest ruhig. Starte nach der Pause, wenn auch deine Muskeln bereit sind.";
  if (schonen && rest <= 30 && verlauf?.trend !== "fällt")
    return "Heute trainierst du leichter. Wenn du noch nicht bereit bist, nimm dir 30 Sekunden mehr.";
  return "Achte auf deine Atmung und Muskelkraft. Der Puls allein bestimmt die Pausenlänge nicht.";
}

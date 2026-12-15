export type CountdownArt = "pause" | "uebung" | "aufwaermen" | "wechsel" | "probe";

/** Ausschließlich echte Countdown-Schritte vertonen. Nach Sperre, Neuladen
 *  oder einer Korrektur um 15 Sekunden keine verpassten Töne nachspielen. */
export function countdownSchritt(vorher: number | null, rest: number, art: CountdownArt) {
  if (vorher == null || rest >= vorher || rest < 0) return null;
  if (rest === 0) return art === "wechsel" ? "start" : "ende";
  if (vorher - rest !== 1) return null;
  if (rest <= 3) return "tick";
  if (art === "pause" && rest === 10) return "zehn";
  return null;
}

/** Nicht vom exakten 5-Sekunden-Tick abhängig sein. Auch beim Fortsetzen
 *  einer Pause mit nur 4 Sekunden Rest noch rechtzeitig leiser werden. */
export function absenkDauer(vorher: number | null, rest: number, art: CountdownArt): number {
  const grenze = art === "wechsel" ? 3 : 5;
  if (art === "probe" || rest <= 0 || rest > grenze || (vorher != null && vorher <= grenze))
    return 0;
  return rest * 1000 + 1800;
}

/** Die Uhr erhält nur die Restsekunden als Text. Ein fester Name verhindert,
 * dass importierte Trainingsdaten den auszuführenden Kurzbefehl ändern.
 * https://support.apple.com/de-de/guide/shortcuts/apd624386f42/ios */
export const TIMER_NAME = "Spotter Timer";

/** Beim Tippen neu berechnen. Ein alter Bildschirmstand nach dem Entsperren
 * darf keinen abgelaufenen Timer starten. Nur Laufzeiten unter einem Tag
 * übergeben, damit unplausible Endzeiten keine langen Timer auslösen. */
export function timerAufruf(endsAt: number, jetzt: number) {
  const sekunden = Math.ceil((endsAt - jetzt) / 1000);
  if (!Number.isSafeInteger(endsAt) || !Number.isSafeInteger(jetzt) ||
      sekunden <= 0 || sekunden >= 86400) return null;
  return `shortcuts://run-shortcut?name=${encodeURIComponent(TIMER_NAME)}&input=text&text=${sekunden}`;
}

/** Nur die Web-App auf iPhone/iPad bietet den externen Start an.
 * iPadOS verwendet auch die Desktop-Kennung von macOS. */
export function kannTimerUebergeben(geraet: Pick<Navigator, "userAgent" | "maxTouchPoints">) {
  return /iPhone|iPad|iPod/.test(geraet.userAgent) ||
    (/Macintosh/.test(geraet.userAgent) && geraet.maxTouchPoints > 1);
}

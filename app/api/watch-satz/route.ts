import { createHash, randomUUID } from "node:crypto";
import { allowRequest, clientKey } from "@/lib/rate-limit";
import { satzDiktat } from "@/lib/satzdiktat";

export const runtime = "nodejs";

const MAX_BYTES = 1024;
const antwort = (status: number, text: string) =>
  new Response(text, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });

/** Kurzbefehle senden ein kleines Wörterbuch. Auch ohne Content-Length
 * höchstens 1 KiB einlesen. Nur die beiden erwarteten Felder akzeptieren. */
async function liesSatz(req: Request) {
  const zuGross = () => antwort(413, "Bitte nur einen einzelnen Satz senden.");
  if (Number(req.headers.get("content-length")) > MAX_BYTES) return zuGross();
  const reader = req.body?.getReader();
  if (!reader) return antwort(400, "Satz fehlt.");
  const daten = new Uint8Array(MAX_BYTES);
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (n + value.byteLength > MAX_BYTES) {
        void reader.cancel().catch(() => {});
        return zuGross();
      }
      daten.set(value, n);
      n += value.byteLength;
    }
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(daten.subarray(0, n)));
    if (!body || typeof body !== "object" || Object.keys(body).length !== 2 ||
        !("code" in body) || typeof body.code !== "string" || !/^[a-f0-9]{48}$/.test(body.code) ||
        !("satz" in body) || typeof body.satz !== "string") {
      return antwort(400, "Prüfe die Felder „code“ und „satz“ im Kurzbefehl.");
    }
    const werte = satzDiktat(body.satz, false, true);
    if (!werte) return antwort(422, "Satz unklar. Beispiel „10 Wiederholungen mit 50 Kilo“.");
    const topic = "spotter-watch-" + createHash("sha256").update(body.code).digest("hex");
    return { topic, werte };
  } catch {
    return antwort(400, "Ungültige JSON-Eingabe.");
  } finally {
    reader.releaseLock();
  }
}

/** Der zufällige Code bestimmt lediglich den Empfangskanal. Weder Text
 * noch Code weiterleiten. Den Satz speichert erst das bestätigende Gerät. */
export async function POST(req: Request) {
  if (!allowRequest("watch-satz:" + clientKey(req).slice(0, 128), 20, 60_000))
    return antwort(429, "Zu viele Anfragen. Bitte eine Minute warten.");
  const url = new URL(req.url);
  const origin = req.headers.get("origin");
  if (origin && origin !== url.origin) return antwort(403, "Anfrage nicht erlaubt.");
  if (url.search) return antwort(400, "Übermittle alle Felder im JSON-Inhalt.");
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return antwort(415, "Wähle im Kurzbefehl JSON als Anfragetext.");

  const basis = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!basis || !key) return antwort(503, "Watch-Empfang ist nicht eingerichtet.");
  const satz = await liesSatz(req);
  if (satz instanceof Response) return satz;

  try {
    const ziel = new URL("/realtime/v1/api/broadcast", basis);
    if (ziel.protocol !== "https:") return antwort(503, "Watch-Empfang ist nicht eingerichtet.");
    const res = await fetch(ziel, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(5000)]),
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [{
          topic: satz.topic,
          event: "satz",
          private: false,
          payload: { ...satz.werte, ts: Date.now(), id: randomUUID() },
        }],
      }),
    });
    await res.body?.cancel();
    if (res.ok) return antwort(202, "Gesendet. Auf dem iPhone prüfen und bestätigen.");
  } catch {
    // Transportfehler können vertrauliche Verbindungsdetails enthalten.
  }
  return antwort(502, "Übertragung fehlgeschlagen. Prüfe den Satz auf dem iPhone.");
}

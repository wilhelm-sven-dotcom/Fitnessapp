import type { DiktatWerte } from "./satzdiktat";

/** Dieser Schlüssel bleibt auf dem Gerät. Er ist weder Bestandteil eines
 * Backups noch der Cloud-Synchronisation. Löschen aller App-Daten entfernt ihn. */
export const WATCH_LOKAL = "wilhelm-training-watch-code";

export function watchCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return hex(bytes);
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
}

export async function watchKanal(code: string) {
  if (!/^[0-9a-f]{48}$/.test(code)) throw new Error("Ungültiger Empfangscode");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return "spotter-watch-" + hex(new Uint8Array(hash));
}

/** Ein Broadcast ist ein unbestätigter Vorschlag. Nur Zahlen annehmen und
 * doppelte, alte oder zeitlich unplausible Pakete verwerfen. */
export function watchVorschlag(eingang: unknown, gesehen: Set<string>, jetzt = Date.now()): DiktatWerte | null {
  if (!eingang || typeof eingang !== "object") return null;
  const { weight, reps, id, ts } = eingang as Record<string, unknown>;
  if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) || gesehen.has(id) ||
      typeof ts !== "number" || !Number.isSafeInteger(ts) || Math.abs(jetzt - ts) > 30_000 ||
      typeof reps !== "string" || !/^[1-9]\d{0,2}$/.test(reps) ||
      typeof weight !== "string" || (weight !== "" && (!/^\d{1,3}(?:\.\d{1,2})?$/.test(weight) || +weight <= 0))) return null;
  gesehen.add(id);
  if (gesehen.size > 64) gesehen.delete(gesehen.values().next().value!);
  return { weight, reps };
}

export function watchText({weight, reps}: DiktatWerte) {
  return reps + " Wiederholungen" + (weight ? " mit " + weight.replace(".", ",") + " kg" : "");
}

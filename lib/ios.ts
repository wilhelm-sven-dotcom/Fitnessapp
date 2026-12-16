import type { HealthAuszug } from "./apple-health";

/** Die optionale iOS-App richtet diesen Kanal ausschließlich in ihrer
 * eigenen Webansicht ein. Safari und die installierte PWA bleiben autark. */
type Kanal = { postMessage: (daten: object) => Promise<unknown> };
function kanal(): Kanal | undefined {
  if (typeof window === "undefined" || window !== window.top ||
      window.location?.origin !== "https://fitnessapp-blush.vercel.app") return;
  return (window as Window & { webkit?: { messageHandlers?: { spotter?: Kanal } } })
    .webkit?.messageHandlers?.spotter;
}

export const istIPhoneApp = () => typeof kanal()?.postMessage === "function";

export function anIPhone(aktion: "ton" | "haptik" | "pause", daten: { art?: string; lautstaerke?: number; bis?: number }) {
  const ziel = kanal();
  if (!ziel) return false;
  try {
    void Promise.resolve(ziel.postMessage({ aktion, ...daten })).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

function werte(daten: unknown) {
  const d = (daten ?? {}) as Record<string, unknown>;
  function zahl(x: unknown, min: number, max: number) {
    return typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : undefined;
  }
  return {
    schlafMin: zahl(d.schlafMin, 1, 960),
    ruhepuls: zahl(d.ruhepuls, 20, 200),
    aktivMinGestern: zahl(d.aktivMinGestern, 0, 1440),
  };
}

export async function appleHealth(): Promise<HealthAuszug> {
  const daten = await kanal()?.postMessage({ aktion: "gesundheit" }) as Partial<HealthAuszug> | null;
  const heute = new Date();
  const datum = [heute.getFullYear(), heute.getMonth() + 1, heute.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  const messung = werte(daten);
  if (!daten || daten.datum !== datum || Object.values(messung).every(v => v == null))
    throw new Error("Keine aktuellen Werte verfügbar.");
  return { datum, ...messung, ueblich: werte(daten.ueblich) };
}

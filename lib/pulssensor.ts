import { sensorPuls } from "./puls";

// Der Browser fragt nur nach Geräten mit dem standardisierten Pulsdienst.
// Verbindungsdaten wie Gerätename und Geräte-ID werden nicht übernommen.
interface Messkanal extends EventTarget {
  readonly value?: DataView | null;
  startNotifications(): Promise<unknown>;
  stopNotifications(): Promise<unknown>;
}
interface PulsGATT {
  connect(): Promise<PulsGATT>;
  disconnect(): void;
  getPrimaryService(name: "heart_rate"): Promise<{
    getCharacteristic(name: "heart_rate_measurement"): Promise<Messkanal>;
  }>;
}
interface PulsBluetooth {
  requestDevice(optionen: { filters: { services: ["heart_rate"] }[] }): Promise<EventTarget & { gatt?: PulsGATT }>;
}

export function pulsBluetooth() {
  if (typeof window === "undefined" || !window.isSecureContext) return;
  const adapter = (window.navigator as Navigator & { bluetooth?: PulsBluetooth }).bluetooth;
  if (typeof adapter?.requestDevice === "function") return adapter;
}

/** Nur durch Antippen starten. Auch beim Abbruch mitten im Verbindungsaufbau
 * keine verspäteten Messungen oder offenen GATT-Verbindungen zurücklassen. */
export async function verbindePuls(
  adapter: PulsBluetooth,
  signal: AbortSignal,
  messen: (bpm?: number) => void,
  getrennt: () => void,
) {
  if (signal.aborted) return;
  const geraet = await adapter.requestDevice({ filters: [{ services: ["heart_rate"] }] });
  if (signal.aborted) return;
  const gatt = geraet.gatt;
  if (!gatt) throw new Error("Kein Pulsdienst.");
  let kanal: Messkanal | undefined;
  let geschlossen = false;
  function wert() {
    if (!geschlossen) messen(sensorPuls(kanal?.value));
  }
  function schliessen() {
    if (geschlossen) return;
    geschlossen = true;
    signal.removeEventListener("abort", schliessen);
    geraet.removeEventListener("gattserverdisconnected", weggefallen);
    if (kanal) {
      kanal.removeEventListener("characteristicvaluechanged", wert);
      void kanal.stopNotifications().catch(() => undefined);
    }
    gatt?.disconnect();
  }
  function weggefallen() {
    schliessen();
    getrennt();
  }
  signal.addEventListener("abort", schliessen, { once: true });
  geraet.addEventListener("gattserverdisconnected", weggefallen);
  try {
    const server = await gatt.connect();
    if (geschlossen) { server.disconnect(); return; }
    const dienst = await server.getPrimaryService("heart_rate");
    if (geschlossen) return;
    kanal = await dienst.getCharacteristic("heart_rate_measurement");
    if (geschlossen) return;
    kanal.addEventListener("characteristicvaluechanged", wert);
    await kanal.startNotifications();
  } catch (e) {
    schliessen();
    throw e;
  }
}

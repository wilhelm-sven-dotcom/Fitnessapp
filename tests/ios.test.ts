import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { anIPhone, appleHealth, istIPhoneApp } from "../lib/ios";

const adresse = "https://fitnessapp-blush.vercel.app";
function webansicht(t: TestContext, postMessage?: (daten: object) => unknown) {
  const alt = Object.getOwnPropertyDescriptor(globalThis, "window");
  const seite = { location: { origin: adresse }, top: {} as unknown,
    webkit: postMessage ? { messageHandlers: { spotter: { postMessage } } } : undefined };
  seite.top = seite;
  Object.defineProperty(globalThis, "window", { value: seite, configurable: true });
  t.after(() => {
    if (alt) Object.defineProperty(globalThis, "window", alt);
    else Reflect.deleteProperty(globalThis, "window");
  });
  return seite;
}

test("Safari behält seine eigenen Signale, auch wenn ein nativer Aufruf fehlschlägt", t => {
  webansicht(t);
  assert.equal(istIPhoneApp(), false);
  assert.equal(anIPhone("ton", { art: "ende", lautstaerke: 2 }), false);
  webansicht(t, () => { throw Error("nicht verfügbar"); });
  assert.equal(anIPhone("haptik", { art: "satz" }), false);
});

test("Nur das Hauptfenster der Spotter-App kann die native Schnittstelle aufrufen", async t => {
  const gesendet: object[] = [];
  const seite = webansicht(t, (x) => { gesendet.push(x); });
  seite.location.origin = adresse + ".beispiel.de";
  assert.equal(anIPhone("pause", { bis: 42000 }), false);
  await assert.rejects(appleHealth());
  seite.location.origin = adresse;
  seite.top = {};
  assert.equal(istIPhoneApp(), false);
  await assert.rejects(appleHealth());
  seite.top = seite;
  assert.equal(istIPhoneApp(), true);
  assert.equal(anIPhone("pause", { bis: 42000 }), true);
  assert.equal(anIPhone("ton", { art: "ende", lautstaerke: 2 }), true);
  assert.deepEqual(gesendet, [{ aktion: "pause", bis: 42000 }, { aktion: "ton", art: "ende", lautstaerke: 2 }]);
});

test("Health übernimmt nur plausible Tageswerte und keine weiteren Felder", async t => {
  const heute = new Date();
  const datum = [heute.getFullYear(), heute.getMonth() + 1, heute.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  let antwort: object | null = { datum, schlafMin: 433, ruhepuls: 220, aktivMinGestern: 0,
    ueblich: { schlafMin: -10, ruhepuls: 63, aktivMinGestern: 8.3 }, weitere: "privat" };
  webansicht(t, (anfrage) => {
    assert.deepEqual(anfrage, { aktion: "gesundheit" });
    return Promise.resolve(antwort);
  });
  assert.deepEqual(await appleHealth(), { datum, schlafMin: 433, ruhepuls: undefined, aktivMinGestern: 0,
    ueblich: { schlafMin: undefined, ruhepuls: 63, aktivMinGestern: undefined } });
  for (antwort of [{ datum: "2001-01-01", schlafMin: 412 }, { datum, ruhepuls: "65" }, null]) {
    await assert.rejects(appleHealth(), /Keine aktuellen/);
  }
});

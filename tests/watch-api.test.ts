import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test, type TestContext } from "node:test";
import { POST } from "../app/api/watch-satz/route";

const code = "0123456789ab".repeat(4);
const satz = "Zwölf Wiederholungen mit zweiundzwanzig Komma fünf Kilo je Hantel";
const url = "https://spotter.example/api/watch-satz";
const basis = "https://test.supabase.co";
let ip = 0;

/** Jeder Test hat eine eigene IP und einen lokalen Ersatz für Realtime. */
function vorbereiten(t: TestContext) {
  const vor = process.env;
  process.env = { ...vor, NEXT_PUBLIC_SUPABASE_URL: basis, NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-key" };
  t.after(() => { process.env = vor; });
  const ausgang: Request[] = [];
  t.mock.method(globalThis, "fetch", async (input: URL, init: RequestInit) => {
    ausgang.push(new Request(input, init));
    return new Response(null, { status: 202 });
  });
  const adresse = "192.0.2." + ++ip;
  function senden(
    body = JSON.stringify({ code, satz }),
    headers: Record<string, string> = {},
    ziel = url,
  ) {
    return POST(new Request(ziel, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8", "x-forwarded-for": adresse, ...headers },
      body,
    }));
  }
  return { senden, ausgang };
}

test("Watch sendet an genau einen abgeleiteten Kanal nur Zahlen, Zeit und Nachrichten-ID", async t => {
  const { senden, ausgang } = vorbereiten(t);
  const start = Date.now();
  const antwort = await senden();
  assert.equal(antwort.status, 202);
  assert.equal(antwort.headers.get("cache-control"), "no-store");
  assert.match(await antwort.text(), /iPhone prüfen und bestätigen/);
  assert.equal(ausgang.length, 1);
  const [sendung] = ausgang;
  assert.equal(sendung.url, basis + "/realtime/v1/api/broadcast");
  assert.equal(sendung.headers.get("apikey"), "test-key");
  assert.equal(sendung.method, "POST");
  assert.equal(sendung.redirect, "error");
  assert.equal(sendung.cache, "no-store");
  const body = await sendung.json();
  const { id, ts } = body.messages[0].payload;
  assert.match(id, /^[0-9a-f-]{36}$/);
  assert.ok(ts >= start && ts <= Date.now());
  assert.deepEqual(body, { messages: [{
    topic: "spotter-watch-" + createHash("sha256").update(code).digest("hex"),
    event: "satz",
    private: false,
    payload: { reps: "12", weight: "22.5", ts, id },
  }] });
});

test("Watch versteht auch Kurzform und Übungen ohne Zusatzgewicht", async t => {
  const { senden, ausgang } = vorbereiten(t);
  for (const text of ["50 kg 10 Wdh", "acht Wiederholungen"]) {
    assert.equal((await senden(JSON.stringify({ code, satz: text }))).status, 202);
  }
  const [a, b] = await Promise.all(ausgang.map(async req => (await req.json()).messages[0].payload));
  assert.equal(a.reps, "10");
  assert.equal(a.weight, "50");
  assert.equal(b.reps, "8");
  assert.equal(b.weight, "");
  assert.notEqual(a.id, b.id);
});

test("Ungültige, mehrdeutige und zu große Eingaben verlassen den Server nicht", async t => {
  const { senden, ausgang } = vorbereiten(t);
  for (const daten of [
    { code: code.slice(1), satz }, { code: code.toUpperCase(), satz },
    { code, satz: 42 }, { code, satz: "50 kg 10 Wdh oder 12" },
    { code, satz: "0 Wiederholungen" }, { code, satz: "1000 kg 10 Wdh" },
    { code, satz, weitereDaten: 100 }, [], null,
  ]) {
    const res = await senden(JSON.stringify(daten));
    assert.ok([400, 422].includes(res.status));
    assert.ok(!(await res.text()).includes(code));
  }
  assert.equal((await senden("{")).status, 400);
  assert.equal((await senden(" ".repeat(1025))).status, 413);
  assert.equal((await senden("", { "content-length": "5000" })).status, 413);
  assert.equal((await senden(undefined, { "content-type": "text/plain" })).status, 415);
  const fremd = await senden(undefined, { origin: "https://example.net" });
  assert.equal(fremd.status, 403);
  assert.equal(fremd.headers.get("access-control-allow-origin"), null);
  assert.equal((await senden(undefined, {}, url + "?code=" + code)).status, 400);
  assert.equal(ausgang.length, 0);
});

test("Watch-Broadcast begrenzt je IP und läuft ohne Konfiguration ins Leere", async t => {
  const { senden, ausgang } = vorbereiten(t);
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  assert.equal((await senden()).status, 503);
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-key";
  for (let i = 0; i < 19; i++) assert.equal((await senden()).status, 202);
  assert.equal((await senden()).status, 429);
  assert.equal(ausgang.length, 19);
});

test("Fehler und Timeout erzeugen keine Erfolgsmeldung und spiegeln keine fremden Daten", async t => {
  const { senden } = vorbereiten(t);
  globalThis.fetch = async () => new Response(code, { status: 503 });
  const fehlgeschlagen = await senden();
  assert.equal(fehlgeschlagen.status, 502);
  assert.ok(!(await fehlgeschlagen.text()).includes(code));
  globalThis.fetch = async () => { throw new DOMException(code, "TimeoutError"); };
  const zuSpaet = await senden();
  assert.equal(zuSpaet.status, 502);
  assert.ok(!(await zuSpaet.text()).includes(code));
});

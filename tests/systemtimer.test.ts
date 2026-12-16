import { test } from "node:test";
import assert from "node:assert/strict";
import { kannTimerUebergeben, timerAufruf } from "../lib/systemtimer";

test("Der Kurzbefehl bekommt nur die beim Tippen verbleibenden aufgerundeten Sekunden", () => {
  const start = Date.UTC(2026, 2, 19, 23, 59, 59);
  const ende = start + 120_000;
  assert.equal(timerAufruf(ende, start), "shortcuts://run-shortcut?name=Spotter%20Timer&input=text&text=120");
  assert.equal(timerAufruf(ende, start + 19_750), "shortcuts://run-shortcut?name=Spotter%20Timer&input=text&text=101");
  assert.equal(timerAufruf(ende + 30_000, start + 19_750), "shortcuts://run-shortcut?name=Spotter%20Timer&input=text&text=131");
  assert.equal(timerAufruf(ende, ende - 1), "shortcuts://run-shortcut?name=Spotter%20Timer&input=text&text=1");
});

test("Abgelaufene, ungültige oder nicht stellbare Timer lösen keine Übergabe aus", () => {
  const jetzt = Date.now();
  for (const ende of [jetzt, jetzt - 1, NaN, Infinity, jetzt + 1.5, jetzt + 86_400_000]) {
    assert.equal(timerAufruf(ende, jetzt), null);
  }
  assert.equal(timerAufruf(jetzt, NaN), null);
  assert.match(timerAufruf(jetzt + 86_399_000, jetzt)!, /&text=86399$/);
});

test("Kurzbefehl für iOS und iPadOS, manuelle Alternative für andere Browser", () => {
  assert.equal(kannTimerUebergeben({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS)", maxTouchPoints: 5 }), true);
  assert.equal(kannTimerUebergeben({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 5 }), true);
  assert.equal(kannTimerUebergeben({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X)", maxTouchPoints: 0 }), false);
  assert.equal(kannTimerUebergeben({ userAgent: "Mozilla/5.0 (Linux; Android)", maxTouchPoints: 5 }), false);
});

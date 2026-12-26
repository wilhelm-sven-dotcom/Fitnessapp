import assert from "node:assert/strict";
import test from "node:test";
import type { ActiveSessionState } from "@/lib/active-session";
import { buildDebriefFacts } from "@/lib/atlas/transcript";
import { LIB } from "@/lib/exercises";
import { abschlussLauf, LAUFBAND, laufText, laufWerte } from "@/lib/laufband";
import { passtZumStudio } from "@/lib/lf-uebernahme";
import { addItem } from "@/lib/session-model";
import { schoneMuskeln } from "@/lib/tagesplan";
import type { GymProfile } from "@/lib/types";
import { ex, satz } from "./helfer";

const band = ex(LAUFBAND);
const ort: GymProfile = { id: "lf", name: "Studio", equip: ["lf:ss-cp"], nurLifeFitness: true };
const datum = "2026-03-19T13:00:00Z";
const entwurf = { minuten: "15", km: "2,5", start: null, sek: 0 };
const start = (): ActiveSessionState => ({
  session: {
    id: "test", date: datum.slice(0, 10), createdAt: datum, source: "atlas", schemaVersion: 1,
    name: "Kraft", focus: "", briefing: "",
    items: [{ id: "a", exerciseId: "chest_press_machine", sets: 1, repLow: 8, repHigh: 12, why: "", intro: "" }],
  },
  currentIndex: 0, backSafe: false, startedAt: datum, schemaVersion: 1, phase: "finish",
  note: "Fertig", backTraffic: "green", entries: { a: [satz(50, 9, 2)] },
});

test("Abschlusslauf ist Teil der Einheit, mit einmaliger Ausnahme und richtigen Einheiten bei ATLAS", () => {
  const alt = start();
  const st = abschlussLauf(alt, band, entwurf, ort.id, ["quads"]);
  assert.deepEqual(alt, start());
  assert.equal(st.session.items.length, 2);
  assert.ok(passtZumStudio(st.session, ort, []));
  assert.equal(schoneMuskeln(st.session, LIB, ["quads"]), st.session);
  assert.equal(st.entries.a, alt.entries.a);
  assert.equal(st.note, alt.note);
  const neu = st.session.items[1];
  assert.equal(laufText(st.entries[neu.id][0]), "15 Min · 2,5 km");
  const fakten = buildDebriefFacts({ state: st, allLib: LIB,
    summary: { sets: 1, tonnage: 450, prs: 0, weekSets: 6, weekTarget: 15 } });
  assert.match(fakten, /Laufband.*15 Min · 2,5 km/);
  assert.doesNotMatch(fakten, /15 Wdh/);
});

test("geplantes Laufband einmalig füllen, korrigieren und entfernen", () => {
  const alt = start();
  alt.session = addItem(alt.session, band);
  const id = alt.session.items[1].id;
  alt.entries[id] = [{ weight: "", reps: "" }];
  const erstes = abschlussLauf(alt, band, entwurf, ort.id, []);
  const neu = abschlussLauf(erstes, band, { ...entwurf, minuten: "22", km: "" }, ort.id, []);
  assert.equal(neu.session.items.length, 2);
  assert.deepEqual(neu.entries[id], [satz("", 22)]);
  const ohne = abschlussLauf({ ...neu, currentIndex: 1 }, band, null, ort.id, []);
  assert.equal(ohne.currentIndex, 0);
  assert.deepEqual(ohne.entries, start().entries);
  assert.deepEqual(ohne.session.items, start().session.items);
});

test("laufende Uhr, ungültige Zeiten und Strecken bleiben Entwürfe", () => {
  const alt = start();
  for (const werte of [{ minuten: "0" }, { minuten: "" }, { minuten: "2.5" },
    { km: "0" }, { km: "1,,5" }, { km: "-1" }, { start: 100 }]) {
    const lauf = { ...entwurf, ...werte };
    assert.equal(ablauf(lauf), alt);
  }
  function ablauf(lauf: Parameters<typeof laufWerte>[0]) {
    return abschlussLauf(alt, band, lauf, ort.id, []);
  }
  assert.equal(laufWerte({ ...entwurf, km: "0.125" })?.streckeM, 125);
  assert.equal(laufText(laufWerte({ ...entwurf, km: "" })!), "15 Min");
});

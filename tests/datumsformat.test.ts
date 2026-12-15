import assert from "node:assert/strict";
import { test } from "node:test";
import { fmtDate, fmtDateShort } from "@/lib/format";
import { fmtPlatteDatum } from "@/lib/platte";

test("Verlauf, Rekorde und Datum auf Heute behalten ihre lokale deutsche Schreibweise", () => {
  for (const iso of ["2026-03-29T01:30:00Z", "2026-10-25T02:30:00Z", "2026-12-31T23:59:59Z"]) {
    const datum = new Date(iso);
    const vorher = (optionen: Intl.DateTimeFormatOptions) =>
      datum.toLocaleDateString("de-DE", optionen);
    assert.equal(fmtDate(iso), vorher({ weekday: "short", day: "2-digit", month: "2-digit" }));
    assert.equal(fmtDateShort(iso), vorher({ day: "2-digit", month: "2-digit", year: "2-digit" }));
    assert.equal(fmtPlatteDatum(datum), [
      vorher({ weekday: "short" }).replace(".", ""),
      datum.getDate() + ".",
      vorher({ month: "short" }).replace(".", ""),
    ].join(" "));
  }
});

test("Ein kaputtes Importdatum bringt die Anzeige nicht zum Absturz", () => {
  const ungueltig = new Date("kein Datum").toLocaleDateString("de-DE");
  assert.equal(fmtDate("kein Datum"), ungueltig);
  assert.equal(fmtDateShort("kein Datum"), ungueltig);
});

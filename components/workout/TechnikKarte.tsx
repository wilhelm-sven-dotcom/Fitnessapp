import { PATTERN_LABEL } from "@/lib/exercises";
import { technikAnsage, technikFehler } from "@/lib/technik";
import type { Exercise, Muscle } from "@/lib/types";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";

// Schaubild, keine Messung. Die Zuordnung kommt aus derselben Quelle wie
// die Trainingsbilanz. Eine Kennzeichnung der Rückenregion verfeinert nur
// die Darstellung und ändert keinen Satz im Training.
const lende = new Set(["back_ext", "seated_back_extension", "deadlift", "superman"]);
const hintereSchulter = new Set([
  "face_pull", "face_pull_cable", "rear_delt_row", "reverse_fly_db", "reverse_fly_machine",
]);

const haupt = "var(--stufe-4)";
const hilfe = "var(--warnung)";
const neutral = "var(--line-card)";

function Muskelkarte({ ex }: { ex: Exercise }) {
  // Die Dehnstation hat je nach gewählter Dehnung ein anderes Ziel.
  if (ex.id === "block_c_mobilitaet" || (ex.custom && ex.pattern === "cardio" && !ex.muscle))
    return null;
  const { primary, secondary } = muscleOf(ex);
  const unten = !ex.custom && lende.has(ex.id);
  const hinten = !ex.custom && hintereSchulter.has(ex.id);
  const farbe = (m: Muscle) => m === primary ? haupt : m === secondary ? hilfe : neutral;
  const name = (m: Muscle) => {
    if (m === "back" && unten) return "Unterer Rücken";
    if (m === "shoulders" && hinten) return "Hintere Schulter";
    return m === "core" ? "Rumpf" : MUSCLE_LABEL[m];
  };
  return (
    <div role="group" aria-label="Beanspruchte Muskeln" data-testid="muskelkarte"
      className="flex items-center gap-3">
      <div className="flex shrink-0 gap-1" aria-hidden>
        {[true, false].map(vorn => (
          <div key={String(vorn)} className="w-12 text-center text-xs text-muted">
            <svg viewBox="0 0 52 100" className="w-full" fill={neutral}
              stroke="var(--card)" strokeWidth="0.8" strokeLinejoin="round">
              <ellipse cx="26" cy="8" rx="6.1" ry="7.5" />
              <path d="M22 13h8v4l10 4-5 19 2 12H15l2-12-5-19 10-4Z" />
              {[false, true].map(rechts => (
                <g key={String(rechts)} transform={rechts ? "translate(52 0) scale(-1 1)" : undefined}>
                  <path d="M10 28Q10 19 18 19L16 28Z" fill={hinten && vorn ? neutral : farbe("shoulders")} />
                  <path d="M10 28L16 27 13 40 7 39Z" fill={farbe(vorn ? "biceps" : "triceps")} />
                  <path d="M7 39L13 40 7 53 3 52Z" fill={farbe("forearms")} />
                  <path d="M3 52L7 53 6 59 1 58Z" />
                  {vorn ? (
                    <>
                      <path d="M18 19H26V31H16L15 27Z" fill={farbe("chest")} />
                      <path d="M16 31H26V49L17 46 18 40Z" fill={farbe("core")} />
                    </>
                  ) : (
                    <>
                      <path d="M18 19H26V37L17 34 15 27Z" fill={unten ? neutral : farbe("back")} />
                      <path d="M17 34L26 37V46H17Z" fill={unten ? farbe("back") : neutral} />
                      <path d="M17 46H26V55Q20 59 14 54Z" fill={farbe("glutes")} />
                    </>
                  )}
                  <path d={vorn ? "M15 47L26 50 22 71H15Z" : "M14 54Q20 59 26 55L22 71H15Z"}
                    fill={farbe(vorn ? "quads" : "hamstrings")} />
                  {vorn && <path d="M21 49L26 50 23 66Z" fill={farbe("adductors")} />}
                  <path d="M15 71H22L20 93H15Q11 80 15 71Z" fill={vorn ? neutral : farbe("calves")} />
                  <path d="M15 93H20L21 99H10Z" />
                </g>
              ))}
            </svg>
            {vorn ? "Vorn" : "Hinten"}
          </div>
        ))}
      </div>
      <dl className="min-w-0 space-y-1.5 break-words leading-tight">
        {[primary, secondary].map((muskel, i) => muskel && (!i || muskel !== primary) ? (
          <div key={muskel}>
            <dt className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" aria-hidden
                style={{ backgroundColor: farbe(muskel) }} />
              {i ? "Hilfsmuskel" : "Hauptmuskel"}
            </dt>
            <dd className="text-sm font-bold text-fg">{name(muskel)}</dd>
          </div>
        ) : null)}
        <div className="text-xs text-muted">
          <dt className="sr-only">Bewegung</dt>
          <dd>{PATTERN_LABEL[ex.pattern]}</dd>
        </div>
      </dl>
    </div>
  );
}

export function TechnikKarte({ ex }: { ex: Exercise }) {
  const fehler = technikFehler(ex);
  return (
    <div className="mt-2 space-y-2 rounded-inner border border-line-card bg-surface-1 px-3 py-2 empty:hidden">
      <Muskelkarte ex={ex} />
      {fehler && (
        <div data-testid="technikfehler"
          className="border-t border-line-card pt-2 text-sm leading-snug text-fg first:border-t-0 first:pt-0">
          <h4 className="font-bold text-warnung">Häufiger Fehler</h4>
          <p>{fehler}</p>
          <p className="mt-1 font-semibold">{technikAnsage(ex)}</p>
        </div>
      )}
    </div>
  );
}

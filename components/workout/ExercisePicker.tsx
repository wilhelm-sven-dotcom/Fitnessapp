"use client";

import { BookOpen, Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { AtlasMark } from "@/components/trainer/AtlasMark";
import { Button } from "@/components/ui/Button";
import { Segment } from "@/components/ui/Segment";
import { Sheet } from "@/components/ui/sheet";
import { GuideSheet } from "@/components/workout/GuideSheet";
import { VariantenSchalter } from "@/components/workout/VariantenSchalter";
import { eindeutigesModell, katalogNr, modellBild } from "@/lib/life-fitness";
import type { Exercise, ModellKey, Muscle } from "@/lib/types";
import {
  auswahlTreffer, tauschAlternativen, UEBUNGSTYP,
  type AuswahlTreffer, type KatalogWahl, type Uebungstyp,
} from "@/lib/uebungsauswahl";
import { cn } from "@/lib/utils";
import { bewegungKey, eineJeBewegung } from "@/lib/varianten";
import { muscleOf, MUSCLE_LABEL, MUSCLE_ORDER } from "@/lib/volume";

const filterStil = "h-11 w-full min-w-0 rounded-kachel border border-line bg-surface-2 px-2 text-base text-fg focus-visible:ring-2 focus-visible:ring-fokus";

function modellText({ modell }: AuswahlTreffer) {
  return modell && `${katalogNr(modell)} · ${modell.label}`;
}

function muskelText(muskeln: readonly Muscle[]) {
  return muskeln.map(m => MUSCLE_LABEL[m]).join(", ");
}

export function ExercisePicker({
  open,
  onClose,
  pool,
  katalog,
  currentId,
  currentModell,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  pool: Exercise[];
  katalog?: readonly KatalogWahl[];
  currentId: string;
  currentModell?: ModellKey;
  onPick: (id: string, modellKey?: ModellKey, bestaetigt?: boolean) => void;
}) {
  const { equip, log, activeGym, allLib } = useTraining();
  const [varianten, setVarianten] = useState(false);
  const [vorschau, setVorschau] = useState<AuswahlTreffer | null>(null);
  const [wahl, setWahl] = useState<AuswahlTreffer | null>(null);
  const [alle, setAlle] = useState(false);
  const [suche, setSuche] = useState("");
  const [typ, setTyp] = useState<Uebungstyp | "">("");
  const [muskel, setMuskel] = useState<Muscle | "">("");
  const [nachTyp, setNachTyp] = useState(false);

  const aktuell = open && currentId ? allLib.find(ex => ex.id === currentId) : undefined;
  const geraetAktuell = currentModell ?? (aktuell && eindeutigesModell(aktuell, equip));
  const ziel = aktuell && (aktuell.pattern !== "cardio" || aktuell.muscle) ? muscleOf(aktuell).primary : undefined;
  const gefiltert = !!(suche.trim() || typ || muskel);
  // Bei Tausch und Ergänzung können mehrere Picker gleichzeitig gemountet
  // sein. Modellbilder und Verlauf erst für den offenen Picker auswerten.
  const ergebnis = useMemo(() => open ? auswahlTreffer({
    pool, katalog, equip, aktuell: currentId, aktuellesModell: geraetAktuell,
    alle, suche, typ: typ || undefined, muskel: muskel || undefined,
  }) : [], [open, pool, katalog, equip, currentId, geraetAktuell, alle, suche, typ, muskel]);

  const kompakt = useMemo(() => {
    if (alle || gefiltert || !ergebnis.length) return ergebnis;
    const auswahl = new Set(eineJeBewegung(ergebnis.map(t => t.ex), {
      log, ort: activeGym?.name, ortId: activeGym?.id, equip,
    }));
    return ergebnis.filter(t => auswahl.has(t.ex) || bewegungKey(t.ex.id) === bewegungKey(currentId));
  }, [alle, gefiltert, ergebnis, log, activeGym, equip, currentId]);
  const treffer = varianten ? ergebnis : kompakt;
  const tipps = muskel && muskel !== ziel ? [] : tauschAlternativen(treffer, aktuell, geraetAktuell);
  const gruppen = new Map<string, AuswahlTreffer[]>();
  for (const t of treffer) {
    if (tipps.includes(t)) continue;
    const titel = nachTyp || t.typ === "ausdauer" ? UEBUNGSTYP[t.typ] : MUSCLE_LABEL[t.muskel];
    if (!gruppen.has(titel)) gruppen.set(titel, []);
    gruppen.get(titel)!.push(t);
  }
  const rang = (t: AuswahlTreffer) => t.gesperrt || t.aktuell ? 2 : t.lokal ? 0 : 1;
  for (const gruppe of gruppen.values()) {
    gruppe.sort((a, b) => rang(a) - rang(b) || a.ex.name.localeCompare(b.ex.name, "de"));
  }

  function zuruecksetzen() {
    setSuche("");
    setTyp("");
    setMuskel("");
  }
  function schliessen() {
    zuruecksetzen();
    setVarianten(false);
    setNachTyp(false);
    setAlle(false);
    setVorschau(null);
    setWahl(null);
    onClose();
  }
  function waehlen(t: AuswahlTreffer, bestaetigt = false) {
    if (t.aktuell || t.gesperrt) return;
    if ((!t.lokal || t.trotzSchonung) && !bestaetigt) return setWahl(t);
    onPick(t.ex.id, t.modell?.key, bestaetigt && !!t.trotzSchonung);
    schliessen();
  }
  function zeile(t: AuswahlTreffer) {
    const { ex, modell } = t;
    const sperre = t.aktuell ? "Aktuell" : t.gesperrt;
    const geraet = modellText(t);
    return (
      <div key={`${ex.id}/${modell?.key ?? ""}`} className="flex items-center gap-1">
        <button
          type="button"
          disabled={!!sperre}
          aria-haspopup={(!t.lokal || t.trotzSchonung) && !sperre ? "dialog" : undefined}
          className={cn(
            "flex min-h-14 min-w-0 flex-1 items-center gap-2 rounded-card bg-surface-2 p-2.5 text-left focus-visible:ring-2 focus-visible:ring-fokus",
            t.aktuell && "ring-2 ring-inset ring-accent",
          )}
          onClick={() => waehlen(t)}
        >
          {modell && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={modellBild(modell)} alt="" loading="lazy" decoding="async"
              className="h-12 w-12 shrink-0 rounded-kachel bg-white object-contain" />
          )}
          <span className="min-w-0 flex-1 break-words text-xs text-muted">
            <span className={cn("block text-sm font-bold", !sperre && "text-fg")} data-testid="picker-row-name">
              {ex.name}
            </span>
            <span className="block">{geraet ?? UEBUNGSTYP[t.typ]}</span>
            {(t.typ !== "ausdauer" || ex.muscle) && (
              <span className="block">
                {MUSCLE_LABEL[t.muskel]}{t.neben && ` · auch ${MUSCLE_LABEL[t.neben]}`}
              </span>
            )}
            {sperre ? (
              <span className="block font-bold">{sperre}</span>
            ) : t.trotzSchonung ? (
              <span className="block font-bold text-warnung">Heute geschont · {muskelText(t.trotzSchonung)}</span>
            ) : !t.lokal && (
              <span className="block font-bold text-accent-ink">Außerhalb deiner Auswahl</span>
            )}
          </span>
          {t.aktuell && <Check size={16} aria-hidden className="shrink-0 text-accent-ink" />}
        </button>
        <button
          type="button"
          aria-label={`Anleitung für ${ex.name}${alle && geraet ? " · " + geraet : ""}`}
          aria-haspopup="dialog"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-accent-ink focus-visible:ring-2 focus-visible:ring-fokus"
          onClick={() => setVorschau(t)}
        >
          <BookOpen size={19} aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <>
      <Sheet open={open} onClose={schliessen} title="Übung wählen" scrollKey={`${alle}/${suche}/${typ}/${muskel}/${nachTyp}`}>
        {katalog && (
          <Segment
            options={[{ value: "ort", label: activeGym?.nurLifeFitness ? "Mein Studio" : "Vor Ort" }, { value: "alle", label: "Alle" }]}
            value={alle ? "alle" : "ort"}
            onChange={v => setAlle(v === "alle")}
            label="Auswahl"
          />
        )}
        <div className="sticky -top-2 z-10 bg-surface-1 py-2">
          <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            aria-label="Übung oder Gerät suchen"
            placeholder="Übung, Muskel oder LF-Nr."
            value={suche}
            onChange={e => setSuche(e.target.value)}
            className="min-h-11 w-full rounded-pill border border-line bg-surface-1 pl-10 pr-3 text-base text-fg focus-visible:ring-2 focus-visible:ring-fokus"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Muskelgruppe" className={filterStil} value={muskel} onChange={e => setMuskel(e.target.value as Muscle | "")}>
            <option value="">Alle Muskeln</option>
            {MUSCLE_ORDER.map(m => <option key={m} value={m}>{MUSCLE_LABEL[m]}</option>)}
          </select>
          <select aria-label="Übungstyp" className={filterStil} value={typ} onChange={e => setTyp(e.target.value as Uebungstyp | "")}>
            <option value="">Alle Typen</option>
            {Object.entries(UEBUNGSTYP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {!alle && katalog?.some(t => t.trotzSchonung) && (
          <p className="mt-2 text-sm leading-snug text-muted">
            Unter „Alle“ kannst du auch heute geschonte Muskeln einmalig einbeziehen.
          </p>
        )}
        {ziel && tipps.length > 0 && (
          <section className="mt-3 space-y-1.5" data-testid="atlas-alternativen">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-extrabold text-accent-ink">
              <AtlasMark size={16} /> ATLAS · Ebenfalls {MUSCLE_LABEL[ziel]}
            </h3>
            {tipps.map(zeile)}
          </section>
        )}
        {!alle && ziel && !tipps.length && !gefiltert && katalog && (
          <div className="mt-3 text-sm text-muted">
            Vor Ort keine passende Alternative für {MUSCLE_LABEL[ziel]}.
            <Button className="mt-2" full variant="secondary" onClick={() => {
              setAlle(true);
              setMuskel(ziel);
            }}>Alle für {MUSCLE_LABEL[ziel]}</Button>
          </div>
        )}
        <div className="my-1 flex items-center justify-between gap-1">
          <span role="status" className="text-sm text-muted">{treffer.length} Treffer</span>
          <select
            className="h-11 min-w-0 bg-surface-1 font-bold text-accent-ink focus-visible:ring-2 focus-visible:ring-fokus"
            value={nachTyp ? "typ" : "muskel"}
            onChange={e => setNachTyp(e.target.value === "typ")}
            aria-label="Gruppieren nach"
          >
            <option value="muskel">Nach Muskel</option>
            <option value="typ">Nach Typ</option>
          </select>
        </div>
        <VariantenSchalter
          anzahl={ergebnis.length - kompakt.length}
          offen={varianten}
          umschalten={() => setVarianten(v => !v)}
        />
        {!treffer.length && (
          <div className="space-y-2 py-2 text-sm text-muted">
            <p>{gefiltert ? "Keine Treffer für diese Auswahl." : "Keine weiteren Übungen verfügbar."}</p>
            {!alle && katalog && <Button variant="secondary" full onClick={() => setAlle(true)}>Im ganzen Katalog suchen</Button>}
            {gefiltert && <Button variant="ghost" full onClick={zuruecksetzen}>Filter zurücksetzen</Button>}
          </div>
        )}
        {Array.from(gruppen, ([titel, gruppe]) => (
          <section key={titel} className="mb-4 space-y-1.5">
            <h3 className="font-display font-extrabold text-fg">{titel} <span className="text-sm text-muted">· {gruppe.length}</span></h3>
            {gruppe.map(zeile)}
          </section>
        ))}
      </Sheet>
      <GuideSheet
        open={open && !!vorschau}
        ex={vorschau?.ex ?? null}
        modelle={vorschau?.modell ? [vorschau.modell] : undefined}
        ort={vorschau?.lokal ? undefined : null}
        onClose={() => setVorschau(null)}
      />
      <Sheet open={open && !!wahl} title={wahl?.trotzSchonung ? "Trotz Schonung tauschen?" : "Nur für diese Einheit?"}
        onClose={() => setWahl(null)}>
        {wahl && (
          <div className="space-y-3">
            <p className="break-words font-bold text-fg">{wahl.ex.name}
              {wahl.modell && <span className="block text-sm text-muted">{modellText(wahl)}</span>}
            </p>
            {wahl.trotzSchonung ? (
              <p className="text-sm text-muted">
                <strong className="mb-1 block text-warnung">Heute geschont · {muskelText(wahl.trotzSchonung)}</strong>
                Diese Übung belastet den geschonten Bereich. Die Ausnahme gilt nur für diese Übung.
                Für weitere Vorschläge bleibt die Schonung aktiv.
                {wahl.modell && !equip.includes(wahl.modell.key) && " Prüfe, ob das Gerät vor Ort ist."}
              </p>
            ) : (
              <p className="text-sm text-muted">
                Diese Wahl liegt außerhalb deiner aktuellen Auswahl. Prüfe, ob du das nötige Gerät hast.
                Dein Profil bleibt unverändert.
              </p>
            )}
            <Button full onClick={() => waehlen(wahl, true)}>
              {wahl.trotzSchonung ? "Trotzdem tauschen" : "Nur für diese Einheit"}
            </Button>
            <Button full variant="ghost" onClick={() => setWahl(null)}>Abbrechen</Button>
          </div>
        )}
      </Sheet>
    </>
  );
}

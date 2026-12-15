"use client";

import { Check, ChevronRight, ExternalLink, Search, X, ZoomIn } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { ChipToggle } from "@/components/ui/ChipToggle";
import { Pressable } from "@/components/ui/pressable";
import { Sheet } from "@/components/ui/sheet";
import { ALLE_GERAETE } from "@/lib/exercises";
import {
  LIFE_FITNESS, STUDIO_LF1, ausBildkatalog, istModell, katalogNr, mitModellen, modellBild,
  modellSuche, pauschal, type Modell,
} from "@/lib/life-fitness";
import { hasFuer } from "@/lib/orte";
import { availableExercises } from "@/lib/today-session";
import type { GymProfile, ModellKey } from "@/lib/types";
import { cn } from "@/lib/utils";
import { eineJeBewegung } from "@/lib/varianten";

const GRUPPEN = [...new Set(LIFE_FITNESS.map((m) => m.gruppe))];
const feld = "min-h-11 min-w-0 rounded-inner border-dick border-rand bg-surface-1 px-3 text-base text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus";

function Foto({ modell, className }: { modell: Modell; className: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={modellBild(modell)} alt="" loading="lazy" className={cn("bg-white object-contain", className)} />;
}

export function LifeFitnessAuswahl({ ort }: { ort: GymProfile }) {
  const [offen, setOffen] = useState(false);
  const gewaehlt = LIFE_FITNESS.filter((m) => ort.equip.includes(m.key));
  return (
    <>
      <Pressable
        className="mb-4 flex w-full items-center gap-3 rounded-inner border-dick border-rand bg-surface-0 p-3 text-left shadow-hart-sm"
        onClick={() => setOffen(true)}
        aria-haspopup="dialog"
      >
        <Foto modell={gewaehlt[0] ?? LIFE_FITNESS[0]} className="h-16 w-16 shrink-0 rounded-kachel" />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-extrabold">Life Fitness</span>
          <span className="block text-sm leading-snug text-muted">
            {gewaehlt.length ? `${gewaehlt.length} ausgewählt · Ändern` : `${LIFE_FITNESS.length} Geräte mit Bildern`}
          </span>
          {!gewaehlt.length && <span className="text-sm font-bold text-accent-ink">Geräte auswählen</span>}
        </span>
        <ChevronRight className="shrink-0" size={20} aria-hidden />
      </Pressable>
      <Sheet open={offen} onClose={() => setOffen(false)} title="Life Fitness">
        <Katalog ort={ort} schliessen={() => setOffen(false)} />
      </Sheet>
    </>
  );
}

/** Ein Entwurf pro Öffnen. Abbrechen, Wischen und Escape verwerfen auch eine
 * importierte Liste. Erst Speichern schreibt den vollständigen Ort einmal. */
function Katalog({ ort, schliessen }: { ort: GymProfile; schliessen: () => void }) {
  const { ersetzeOrtGeraete, allLib, disabledExercises } = useTraining();
  const [auswahl, setAuswahl] = useState(() => ort.equip.filter(istModell));
  const [suche, setSuche] = useState("");
  const [gruppe, setGruppe] = useState("");
  const [nurAuswahl, setNurAuswahl] = useState(false);
  const [importieren, setImportieren] = useState(false);
  const [nummern, setNummern] = useState("");
  const [detail, setDetail] = useState<Modell | null>(null);
  const liste = useRef<HTMLDivElement>(null);
  const ausloeser = useRef<HTMLButtonElement>(null);
  const [ersetzen, setErsetzen] = useState(false);
  const leer = !!ort.nurLifeFitness && auswahl.length === 0;
  const { neu, uebrige, doppelte, zahl } = useMemo(() => {
    const basis = ort.nurLifeFitness ? [] : ort.equip;
    const kombiniert = mitModellen(basis, auswahl, false);
    const uebrige = ALLE_GERAETE.filter((e) => pauschal(e.key) && kombiniert.includes(e.key));
    const doppelte = basis.filter(pauschal).length - uebrige.length;
    const neu = ersetzen && auswahl.length > 0 ? kombiniert.filter((k) => !pauschal(k)) : kombiniert;
    const has = hasFuer({ ...ort, equip: neu });
    const zahl = eineJeBewegung(availableExercises(allLib, has, disabledExercises), { equip: neu }).length;
    return { neu, uebrige, doppelte, zahl };
  }, [ort, auswahl, ersetzen, allLib, disabledExercises]);
  const importKeys = ausBildkatalog(nummern);
  const treffer = useMemo(() => LIFE_FITNESS.filter((m) =>
    (!gruppe || gruppe === m.gruppe) && (!nurAuswahl || auswahl.includes(m.key)) && modellSuche(m, suche)
  ), [gruppe, nurAuswahl, auswahl, suche]);

  function zurListe() {
    setSuche("");
    setGruppe("");
    liste.current?.scrollTo(0, 0);
  }
  function toggle(key: ModellKey) {
    setAuswahl((alt) => alt.includes(key) ? alt.filter((k) => k !== key) : [...alt, key]);
  }
  function uebernehmen(keys: readonly ModellKey[]) {
    setAuswahl([...keys]);
    setNurAuswahl(true);
    setImportieren(false);
    zurListe();
  }
  function detailSchliessen() {
    setDetail(null);
    requestAnimationFrame(() => (ausloeser.current?.isConnected ? ausloeser.current : liste.current)?.focus());
  }

  return (
    <>
      <div className={cn("flex-col gap-2", detail ? "hidden" : "flex")}
        style={{ height: "clamp(300px, calc(78dvh - 2.5rem - env(safe-area-inset-bottom)), 700px)" }}>
        <div className="flex items-center justify-between gap-2">
          <span className="min-w-0 truncate text-sm font-bold">{ort.name}</span>
          <Pressable className="min-h-11 shrink-0 text-sm font-semibold underline underline-offset-4"
            onClick={() => setImportieren(!importieren)} aria-expanded={importieren}>
            {importieren ? "Zurück zu den Bildern" : "Nummern einfügen"}
          </Pressable>
        </div>
        {importieren ? (
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
            <p className="text-sm text-muted">
              Kopiere die Liste aus dem Bildkatalog oder gib die Nummern mit Kommas ein.
              Die Liste ersetzt die aktuelle Life-Fitness-Auswahl im Entwurf.
            </p>
            <textarea
              aria-label="Nummern aus dem Bildkatalog" placeholder="LF1: 001, 011, 039"
              className={cn(feld, "w-full py-2")} rows={3}
              value={nummern} onChange={(e) => setNummern(e.target.value)}
            />
            {nummern && !importKeys && <p role="alert" className="text-sm text-gefahr">
              Bitte nur Nummern von 001 bis {LIFE_FITNESS.length} eintragen.
            </p>}
            <Button full variant="strong" disabled={!importKeys} onClick={() => importKeys && uebernehmen(importKeys)}>
              {importKeys ? `${importKeys.length} übernehmen` : "Übernehmen"}
            </Button>
            <Button full variant="secondary" onClick={() => uebernehmen(STUDIO_LF1)}>
              Studiovorlage laden ({STUDIO_LF1.length})
            </Button>
          </div>
        ) : (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" ref={liste} tabIndex={-1}>
              <div className="top-0 z-10 space-y-2 bg-surface-1 pb-2 [@media(min-height:660px)]:sticky">
                <div className="relative">
                  <Search size={16} aria-hidden className="absolute left-3 top-3.5 text-muted" />
                  <input aria-label="Life Fitness suchen" type="search" value={suche}
                    onChange={(e) => { setSuche(e.target.value); liste.current?.scrollTo(0, 0); }}
                    placeholder="Gerät, Nummer oder Code" className={cn(feld, "w-full pl-9")} />
                </div>
                <div className="flex items-center gap-2">
                  <select className={cn(feld, "flex-1")} aria-label="Serie oder Gerätetyp" value={gruppe}
                    onChange={(e) => { setGruppe(e.target.value); liste.current?.scrollTo(0, 0); }}>
                    <option value="">Alle Serien</option>
                    {GRUPPEN.map((g) => <option key={g}>{g}</option>)}
                  </select>
                  <ChipToggle active={nurAuswahl} onClick={() => { zurListe(); setNurAuswahl(!nurAuswahl); }}>
                    Auswahl ({auswahl.length})
                  </ChipToggle>
                </div>
              </div>
              <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted">
                <span role="status">{treffer.length} Treffer</span>
                {!!treffer.length && (
                  <Pressable className="min-h-11 font-semibold text-fg underline underline-offset-4"
                    onClick={() => {
                      const keys = new Set(treffer.map((m) => m.key));
                      setAuswahl(treffer.every((m) => auswahl.includes(m.key))
                        ? auswahl.filter((k) => !keys.has(k))
                        : [...new Set([...auswahl, ...keys])]);
                    }}>
                    {treffer.every((m) => auswahl.includes(m.key)) ? "Treffer abwählen" : "Alle Treffer wählen"}
                  </Pressable>
                )}
              </div>
              {!treffer.length && (
                <div className="my-4 text-center text-sm text-muted">
                  <p>{nurAuswahl && !auswahl.length ? "Noch keine Geräte ausgewählt." : "Keine passenden Geräte."}</p>
                  <Button variant="ghost" full onClick={() => { zurListe(); setNurAuswahl(false); }}>Alle anzeigen</Button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 pb-1">
                {treffer.map((m) => {
                  const an = auswahl.includes(m.key);
                  return (
                    <div key={m.key} className={cn("flex min-w-0 flex-col overflow-hidden rounded-inner border-dick",
                      an ? "border-accent bg-surface-2" : "border-line-card")}>
                      <button type="button" aria-pressed={an} onClick={() => toggle(m.key)}
                        className="flex flex-1 flex-col text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-fokus">
                        <span className="relative block w-full bg-white">
                          <Foto modell={m} className="h-32 w-full px-1 pb-1 pt-5" />
                          <span className="absolute left-1 top-1 rounded-pill bg-strong px-2 py-0.5 text-xs font-bold tabular-nums text-on-strong">
                            {katalogNr(m)}
                          </span>
                          <span aria-hidden className={cn("absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full border-2",
                            an ? "border-accent bg-accent text-on-accent" : "border-slate-400 bg-white")}>
                            {an && <Check size={16} strokeWidth={3} />}
                          </span>
                        </span>
                        <span className="w-full hyphens-auto break-words px-2 pt-2 text-sm font-bold leading-tight">{m.deutsch}</span>
                        <span className="w-full break-words px-2 pt-1 text-xs text-muted">{m.label}</span>
                      </button>
                      <Pressable className="flex min-h-11 items-center justify-between gap-1 px-2 text-xs font-bold text-accent-ink"
                        aria-label={`Foto vergrößern · ${m.label}`} onClick={(e) => {
                          ausloeser.current = e.currentTarget;
                          setDetail(m);
                        }}>
                        {m.code || "Details"} <ZoomIn size={16} aria-hidden />
                      </Pressable>
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">Produktbilder © Life Fitness · Dezember 2026</p>
            </div>
            {!ort.nurLifeFitness && uebrige.length > 0 && auswahl.length > 0 && (
              <label className="flex min-h-11 items-center gap-2 text-xs leading-snug">
                <input type="checkbox" className="h-5 w-5 shrink-0 accent-accent" checked={ersetzen}
                  onChange={(e) => setErsetzen(e.target.checked)} />
                {uebrige.length <= 3
                  ? `Auch ${uebrige.map((e) => e.label).join(", ")} ohne Modellangabe entfernen`
                  : `Auch übrige Maschinen, Kabelzug, Bank und Bike ohne Modell entfernen (${uebrige.length})`}
              </label>
            )}
            <p className="text-xs text-muted" aria-live="polite">
              {leer ? (
                <span className="font-semibold text-fg">Wähle mindestens ein Life-Fitness-Gerät aus.</span>
              ) : (
                <>{auswahl.length} ausgewählt · {zahl} {zahl === 1 ? "Kraftübung" : "Kraftübungen"} am Ort</>
              )}
              {doppelte > 0 && <span className="block">
                {doppelte === 1 ? "1 doppelter Eintrag entfällt." : `${doppelte} doppelte Einträge entfallen.`}
              </span>}
            </p>
          </>
        )}
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={schliessen}>Abbrechen</Button>
          {!importieren && <Button className="flex-1" disabled={leer} onClick={() => {
            if (leer) return;
            ersetzeOrtGeraete(ort.id, neu);
            schliessen();
          }}>Speichern</Button>}
        </div>
      </div>
      {detail && (
        <div className="flex flex-col gap-3" style={{ height: "clamp(380px, 71dvh, 700px)" }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              detailSchliessen();
            }
          }}>
          <div className="flex items-center justify-between">
            <h4 className="font-display text-xl font-extrabold">{detail.label}</h4>
            <Button autoFocus variant="ghost" aria-label="Foto schließen" onClick={detailSchliessen}><X size={20} /></Button>
          </div>
          <Foto modell={detail} className="min-h-0 w-full flex-1 rounded-inner" />
          <p className="text-sm">{katalogNr(detail)} · {detail.deutsch} {detail.code}</p>
          <a className="flex min-h-11 items-center gap-2 text-sm underline" href={detail.url} target="_blank" rel="noopener noreferrer">
            Bei Life Fitness ansehen <ExternalLink size={16} aria-hidden />
          </a>
          <Button full onClick={() => { toggle(detail.key); detailSchliessen(); }}>
            {auswahl.includes(detail.key) ? "Aus Auswahl entfernen" : "Auswählen"}
          </Button>
        </div>
      )}
    </>
  );
}

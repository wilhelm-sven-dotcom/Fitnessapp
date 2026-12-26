"use client";

import { Check, ChevronDown, Dumbbell, Eye, EyeOff, Pencil, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { CustomExerciseEditor } from "@/components/exercises/CustomExerciseEditor";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ChipToggle } from "@/components/ui/ChipToggle";
import { Pressable } from "@/components/ui/pressable";
import { Segment } from "@/components/ui/Segment";
import { Sheet } from "@/components/ui/sheet";
import { GeraetBild } from "@/components/geraete/GeraetBild";
import { GeraetFotoAktionen } from "@/components/geraete/GeraetFotoAktionen";
import type { GeraetKey } from "@/components/geraete/GeraetZeichnung";
import { GuideSheet } from "@/components/workout/GuideSheet";
import { BewegungsMini } from "@/components/bewegung/BewegungsMini";
import { MUSTER_BILD } from "@/lib/bewegung";
import { REGION_VAR, regionOf } from "@/lib/phasen/band";
import { WarmupCatalogSection } from "@/components/warmup/WarmupCatalogSection";
import { eineJeBewegung } from "@/lib/varianten";
import { VariantenSchalter } from "@/components/workout/VariantenSchalter";
import { useTraining } from "@/components/providers/TrainingProvider";
import { geraetText } from "@/lib/equipment";
import { istHantelUebung, PATTERN_LABEL } from "@/lib/exercises";
import { GERAETE_REIHENFOLGE, geraetName, geraetVon } from "@/lib/geraete";
import { katalogNr, LIFE_FITNESS, modelleFuer } from "@/lib/life-fitness";
import { hasFuer } from "@/lib/orte";
import { reqOk } from "@/lib/progression";
import { passtZurSuche, typVon, UEBUNGSTYP, type Uebungstyp } from "@/lib/uebungsauswahl";
import { MUSCLE_LABEL, MUSCLE_ORDER, muscleOf } from "@/lib/volume";
import { cn } from "@/lib/utils";
import type { Exercise, Muscle, Pattern } from "@/lib/types";

// Muscle-logical order for the catalog groups (matches PATTERN_LABEL).
const PATTERN_ORDER: Pattern[] = [
  "squat",
  "lunge",
  "hinge",
  "hpush",
  "vpush",
  "hpull",
  "vpull",
  "lateral",
  "arm",
  "core",
  "calf",
  "cardio",
];

const AUSSTATTUNG = [
  { value: "gesamt", label: "Gesamt" },
  { value: "geraete", label: "Geräte" },
  { value: "hanteln", label: "Hanteln" },
] as const;

const ALLE_MODELLE = LIFE_FITNESS.map((m) => m.key);
const TYPEN = Object.keys(UEBUNGSTYP) as Uebungstyp[];

/** Übungen mit frei wählbarem Gewicht (z. B. Goblet Squat) einmal bei den Kurzhanteln führen. */
function hantelArt(ex: Exercise) {
  if (!istHantelUebung(ex)) return null;
  return ex.req.includes("bar") ? "Langhanteln" : "Kurzhanteln";
}

/** Eine Katalog-Gruppe für eine Maschine, Hantelart oder ein Bewegungsmuster. */
interface Gruppe {
  key: string;
  titel: string;
  list: Exercise[];
  pat?: Pattern;
  geraet?: GeraetKey;
  hantel?: boolean;
}

export default function ExerciseCatalogPage() {
  const {
    allLib,
    exerciseVideos,
    has,
    disabledExercises,
    toggleExerciseDisabled,
    setzeAusgeblendeteUebungen,
    gyms,
    activeGym,
    nurStudio,
    log,
  } = useTraining();
  // Katalog nach Ort: null = der heutige Ort; „alle“ = der ganze Katalog.
  const [sicht, setSicht] = useState<string | null>(null);
  const sichtId = sicht ?? activeGym?.id ?? "alle";
  // Die erweiterte Ansicht gilt nur für diese Seite. Studio und Plan bleiben unverändert.
  const [alleAnsehen, setAlleAnsehen] = useState(false);
  const vorschau = nurStudio && alleAnsehen;
  const studioFilter = nurStudio && !alleAnsehen;
  const ortSicht = nurStudio
    ? (vorschau ? null : activeGym)
    : sichtId === "alle" ? null : (gyms.find((g) => g.id === sichtId) ?? null);
  const mitHanteln = studioFilter && !!activeGym?.studioHanteln;
  const nachGeraet = studioFilter || !!ortSicht?.nurGeraete;
  const hasSicht = useMemo(() => (ortSicht ? hasFuer(ortSicht) : has), [ortSicht, has]);
  const [ausstattung, setAusstattung] = useState<(typeof AUSSTATTUNG)[number]["value"]>("gesamt");
  const art = mitHanteln ? ausstattung : "gesamt";
  // Im Studiomodus müssen auch Zähler, Suche und „Alle einblenden“ dieselbe
  // Auswahl sehen. Ausgeblendete Varianten bleiben einzeln erreichbar.
  const katalog = useMemo(() => {
    if (!studioFilter) return allLib;
    if (!activeGym) return [];
    return allLib.filter((e) => {
      if (e.custom || !reqOk(e, hasSicht)) return false;
      return art === "gesamt" || istHantelUebung(e) === (art === "hanteln");
    });
  }, [studioFilter, activeGym, allLib, hasSicht, art]);
  const katalogIds = useMemo(() => new Set(katalog.map((e) => e.id)), [katalog]);
  const ausgeblendeteIds = disabledExercises.filter((id) => katalogIds.has(id));
  const ausgeblendet = ausgeblendeteIds.length;
  const [vorEinblenden, setVorEinblenden] = useState<string[] | null>(null);
  const [q, setQ] = useState("");
  const [patFilter, setPatFilter] = useState<Pattern | null>(null);
  const [muscleFilter, setMuscleFilter] = useState<Muscle | null>(null);
  const [typFilter, setTypFilter] = useState<Uebungstyp | null>(null);
  const [varianten, setVarianten] = useState(false);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [auswahl, setAuswahl] = useState<Exercise | null>(null);
  const selected = auswahl && katalogIds.has(auswahl.id) ? auswahl : null;
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Exercise | null>(null);

  const customCount = useMemo(() => katalog.filter((e) => e.custom).length, [katalog]);
  const [filterBlatt, setFilterBlatt] = useState<"muster" | "muskel" | "typ" | null>(null);
  const bestand = useMemo(
    () => studioFilter && !varianten
      ? eineJeBewegung(katalog, { equip: activeGym?.equip, disabled: disabledExercises })
      : katalog,
    [studioFilter, varianten, katalog, activeGym, disabledExercises],
  );
  const jeMuster = useMemo(() => {
    const m = new Map<Pattern, number>();
    for (const e of bestand) m.set(e.pattern, (m.get(e.pattern) ?? 0) + 1);
    return m;
  }, [bestand]);
  const muster = nurStudio ? PATTERN_ORDER.filter((p) => jeMuster.has(p)) : PATTERN_ORDER;
  const muskeln = nurStudio ? MUSCLE_ORDER.filter((m) => katalog.some((e) => {
    const { primary, secondary } = muscleOf(e);
    return primary === m || secondary === m;
  })) : MUSCLE_ORDER;

  const ort = ortSicht ?? (!nurStudio && onlyAvailable ? activeGym : null);
  const passendeModelle = useMemo(() => {
    // Bei mehreren passenden Modellen das eigene zuerst zeigen.
    const eigene = new Set(activeGym?.equip);
    const auswahl = ort?.equip ?? [...ALLE_MODELLE].sort((a, b) => Number(eigene.has(b)) - Number(eigene.has(a)));
    return new Map(katalog.map((ex) => [ex.id, modelleFuer(ex, auswahl)]));
  }, [katalog, ort, activeGym]);
  const modelleAmOrt = useMemo(() => {
    const suche = q.trim();
    return new Map(katalog.map((ex) => {
      const alle = passendeModelle.get(ex.id) ?? [];
      // Freies Gewicht ist im Studiokatalog auch unter „Kurzhanteln“ einsortiert.
      const nachHantelart = mitHanteln && hantelArt(ex)?.toLowerCase().includes(suche.toLowerCase());
      const liste = !suche || nachHantelart ? alle : alle.filter((m) => passtZurSuche(ex, m, suche));
      const passt = !suche || nachHantelart || liste.length > 0 || passtZurSuche(ex, undefined, suche);
      return [ex.id, { passt, liste }];
    }));
  }, [katalog, passendeModelle, q, mitHanteln]);

  // Suche + Muster-/Muskel-Filter; am Ort nur, was er hergibt. Ort „nur an
  // Geräten“: Gruppen je Gerät, sonst nach Bewegungsmuster.
  const { gruppen: groups, weitere } = useMemo(() => {
    const match = (e: Exercise) => {
      if (!modelleAmOrt.get(e.id)?.passt) return false;
      if (patFilter && e.pattern !== patFilter) return false;
      if (vorschau && typFilter && typVon(e) !== typFilter) return false;
      if (muscleFilter) {
        const m = muscleOf(e);
        if (m.primary !== muscleFilter && m.secondary !== muscleFilter) return false;
      }
      return nurStudio || (!ort && !onlyAvailable) || reqOk(e, hasSicht);
    };
    const alle = katalog.filter(match);
    const kompakt = ort ? eineJeBewegung(alle, {
      log, ort: ort.name, ortId: ort.id, equip: ort.equip, disabled: disabledExercises,
    }) : alle;
    const weitere = alle.length - kompakt.length;
    const liste = varianten ? alle : kompakt;
    const sortiert = (l: Exercise[]) => l.sort((a, b) => a.name.localeCompare(b.name, "de"));
    if (nachGeraet) {
      // Auch Hantelübungen auf einer Life-Fitness-Bank nur einmal anzeigen.
      const geraete = mitHanteln ? liste.filter((e) => !istHantelUebung(e)) : liste;
      const out: Gruppe[] = GERAETE_REIHENFOLGE.map((k) => ({
        key: k,
        titel: geraetName(k),
        geraet: k,
        list: sortiert(geraete.filter((e) => geraetVon(e) === k)),
      }));
      if (mitHanteln) {
        for (const titel of ["Kurzhanteln", "Langhanteln"]) {
          out.push({ key: titel, titel, hantel: true, list: sortiert(liste.filter((e) => hantelArt(e) === titel)) });
        }
      }
      const rest = sortiert(geraete.filter((e) => geraetVon(e) === null));
      if (rest.length) out.push({ key: "weitere", titel: "Weitere Geräte", list: rest });
      return { gruppen: out.filter((g) => g.list.length > 0), weitere };
    }
    const gruppen: Gruppe[] = PATTERN_ORDER.map((pat) => ({
      key: pat,
      titel: PATTERN_LABEL[pat],
      pat,
      list: sortiert(liste.filter((e) => e.pattern === pat)),
    })).filter((g) => g.list.length > 0);
    return { gruppen, weitere };
  }, [katalog, patFilter, muscleFilter, typFilter, vorschau, nurStudio, mitHanteln, ort, onlyAvailable, hasSicht, nachGeraet, modelleAmOrt, disabledExercises, log, varianten]);

  const shown = groups.reduce((a, g) => a + g.list.length, 0);

  function filterZuruecksetzen() {
    setPatFilter(null);
    setMuscleFilter(null);
    setTypFilter(null);
    setOnlyAvailable(false);
    setAusstattung("gesamt");
  }

  function alleEinblendenOderRueckgaengig() {
    if (ausgeblendet > 0) {
      setVorEinblenden(nurStudio ? ausgeblendeteIds : disabledExercises);
      setzeAusgeblendeteUebungen(nurStudio ? disabledExercises.filter((id) => !katalogIds.has(id)) : []);
    } else if (vorEinblenden) {
      const zurueck = nurStudio ? vorEinblenden.filter((id) => katalogIds.has(id)) : vorEinblenden;
      setzeAusgeblendeteUebungen([...new Set([...disabledExercises, ...zurueck])]);
      setVorEinblenden(null);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow={`${bestand.length} ${bestand.length === 1 ? "Übung" : "Übungen"}${customCount ? ` · ${customCount} eigene` : ""}${vorschau ? ` · ${LIFE_FITNESS.length} Life-Fitness-Modelle` : ""}`}
        title="Übungskatalog"
        subtitle={vorschau
          ? "Deine Studioauswahl bleibt gleich. Für eine einzelne Einheit wähle im Training „+ Übung“ und dann „Alle“."
          : mitHanteln
          ? "Life Fitness sowie Kurz- und Langhanteln in deinem Studio."
          : nurStudio ? "Nur Übungen an den Life-Fitness-Geräten deines Studios." : undefined}
      />

      {nurStudio && (
        <Segment
          label="Katalogumfang"
          options={[
            { value: "studio", label: "Mein Studio" },
            { value: "alle", label: "Alle Übungen" },
          ]}
          value={vorschau ? "alle" : "studio"}
          onChange={(v) => {
            setAlleAnsehen(v === "alle");
            if (v === "studio") filterZuruecksetzen();
          }}
          className="mb-3"
        />
      )}

      {mitHanteln && (
        <Segment
          label="Ausstattung im Studio"
          options={AUSSTATTUNG}
          value={art}
          onChange={setAusstattung}
          className="mb-3"
        />
      )}

      {!nurStudio && gyms.length > 0 && (
        <Segment
          label="Katalog für Ort"
          options={[
            ...gyms.map((g) => ({ value: g.id, label: g.name })),
            { value: "alle", label: "Alle" },
          ]}
          value={sichtId}
          onChange={(v) => setSicht(v)}
          className="mb-3"
        />
      )}

      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
            aria-hidden
          />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="search"
            inputMode="search"
            autoCapitalize="off"
            placeholder={nurStudio ? "Übung, Gerät oder Nummer" : "Übung suchen…"}
            aria-label="Übung suchen"
            className="min-h-11 w-full rounded-pill border border-line bg-surface-1 py-2.5 pl-9 pr-3 text-base text-fg placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          />
        </div>
        {!nurStudio && (
          <Pressable
            onClick={() => {
              setEditing(null);
              setEditorOpen(true);
            }}
            aria-label="Eigene Übung anlegen"
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill bg-strong px-4 text-sm font-bold text-on-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            <Plus size={18} strokeWidth={2.5} aria-hidden /> Neu
          </Pressable>
        )}
      </div>

      {/* Filter in EINER Zeile: Muster und Muskel öffnen je ein Blatt, dazu
          der Geräte-Schalter. Die Liste beginnt so direkt darunter. */}
      <div className="mb-2 flex items-center gap-2">
        {(
          [
            ["muster", patFilter ? PATTERN_LABEL[patFilter] : "Muster", !!patFilter],
            ["muskel", muscleFilter ? MUSCLE_LABEL[muscleFilter] : "Muskel", !!muscleFilter],
            ["typ", typFilter ? UEBUNGSTYP[typFilter] : "Typ", !!typFilter],
          ] as const
        ).map(([key, label, aktiv]) => key === "typ" && !vorschau ? null : (
          <Pressable
            key={key}
            onClick={() => setFilterBlatt(key)}
            aria-haspopup="dialog"
            className={cn(
              "flex min-h-11 min-w-0 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
              aktiv ? "bg-strong text-on-strong" : "border border-line text-fg",
            )}
          >
            <span className="truncate">{label}</span>
            <ChevronDown size={16} className="shrink-0" aria-hidden />
          </Pressable>
        ))}
        {!nurStudio && !ortSicht && (
          <ChipToggle active={onlyAvailable} onClick={() => setOnlyAvailable((v) => !v)}>
            Meine Geräte
          </ChipToggle>
        )}
      </div>
      <VariantenSchalter anzahl={weitere} offen={varianten} umschalten={() => setVarianten((v) => !v)} />
      <div className="mb-4 flex min-h-8 items-center justify-between gap-2 px-1 text-sm text-muted">
        <span className="tabular-nums">{shown} Treffer</span>
        {(patFilter || muscleFilter || typFilter || onlyAvailable || art !== "gesamt") && (
          <Pressable
            onClick={filterZuruecksetzen}
            className="flex min-h-11 items-center rounded-pill px-2 font-semibold text-fg underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            Filter zurücksetzen
          </Pressable>
        )}
      </div>

      {!vorschau && (ausgeblendet > 0 || vorEinblenden?.some((id) => katalogIds.has(id))) && (
        <div
          role="status"
          className="mb-4 flex items-center gap-3 rounded-inner border-dick border-rand bg-surface-1 px-3.5 py-2.5"
        >
          <p className="min-w-0 flex-1 text-sm leading-snug text-fg">
            {ausgeblendet > 0
              ? `${ausgeblendet} ${ausgeblendet === 1 ? "Übung ist" : "Übungen sind"} ausgeblendet und ${ausgeblendet === 1 ? "wird" : "werden"} nicht geplant.`
              : nurStudio ? "Alle Übungen dieser Auswahl sind wieder eingeblendet." : "Alle Übungen sind wieder eingeblendet."}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0"
            onClick={alleEinblendenOderRueckgaengig}
          >
            {ausgeblendet > 0 ? "Alle einblenden" : "Rückgängig"}
          </Button>
        </div>
      )}

      {groups.length === 0 ? (
        <EmptyState
          bild="nichts-gefunden"
          title="Nichts gefunden"
          description={studioFilter
            ? "Wähle „Alle Übungen“, um auch außerhalb deiner Studioauswahl zu suchen."
            : vorschau
            ? "Suche nach einer anderen Übung oder der Nummer aus deinem Gerätekatalog."
            : "Kein Treffer für diese Kombination — Filter lockern oder eine eigene Übung anlegen."}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQ("");
                filterZuruecksetzen();
              }}
            >
              Filter zurücksetzen
            </Button>
          }
        />
      ) : (
        groups.map((g) => {
          return (
            <section key={g.key} className="mb-5">
              {/* Gruppenkopf: Gerät mit Bild und Kamera-Knopf, sonst die Figur
                  des Musters EINMAL — die Zeilen nennen Muskel und Gerät. */}
              <div className="mb-2 flex items-center gap-3 px-1">
                {g.geraet ? (
                  <span
                    aria-hidden
                    className="h-12 w-16 shrink-0 overflow-hidden rounded-kachel border-dick border-rand bg-surface-1"
                  >
                    <GeraetBild geraet={g.geraet} modell={modelleAmOrt.get(g.list[0].id)?.liste[0]} dekorativ klein />
                  </span>
                ) : g.hantel ? (
                  <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-kachel border-dick border-rand bg-surface-1">
                    <Dumbbell size={26} aria-hidden />
                  </span>
                ) : g.pat ? (
                  <BewegungsMini id={MUSTER_BILD[g.pat]} className="h-12 w-12" />
                ) : null}
                <h2
                  className={cn(
                    "min-w-0 flex-1 text-base font-bold text-fg",
                    (g.geraet || g.hantel) && "font-display text-lg font-extrabold",
                  )}
                >
                  {g.titel}
                </h2>
                <span className="text-sm tabular-nums text-muted">{g.list.length}</span>
                {g.geraet && <GeraetFotoAktionen geraet={g.geraet} kompakt />}
              </div>
              <div className="overflow-hidden rounded-card border-dick border-rand bg-surface-1">
                {g.list.map((ex, rowIdx) => {
                  const hasVideo = !!exerciseVideos[ex.id];
                  const modelle = modelleAmOrt.get(ex.id)?.liste ?? [];
                  const available = reqOk(ex, hasSicht) && (!vorschau || !modelle.length ||
                    modelle.some((m) => activeGym?.equip.includes(m.key)));
                  const farbe = REGION_VAR[regionOf(ex)];
                  const off = disabledExercises.includes(ex.id);
                  const m = muscleOf(ex);
                  return (
                    <div
                      key={ex.id}
                      className={cn(
                        "flex items-center gap-1 pr-1",
                        rowIdx > 0 && "border-t border-line-card",
                      )}
                    >
                      <Pressable
                        onClick={() => setAuswahl(ex)}
                        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-fokus"
                      >
                        <span
                          aria-hidden
                          className="h-4 w-4 shrink-0 rounded-xs border-dick border-rand"
                          style={{ backgroundColor: available && !off ? farbe : "var(--surface-2)" }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                            <span
                              className={cn(
                                "text-base font-semibold leading-snug",
                                available && !off ? "text-fg" : "text-muted",
                                off && "line-through",
                              )}
                            >
                              {ex.name}
                            </span>
                            {ex.custom && (
                              <span className="shrink-0 rounded-pill border border-line px-2 py-0.5 text-3xs font-semibold text-muted">
                                Eigene
                              </span>
                            )}
                            {vorschau && !available && (
                              <span className="shrink-0 rounded-pill border border-line px-2 py-0.5 text-3xs font-semibold text-muted">
                                Außerhalb deiner Auswahl
                              </span>
                            )}
                            {off && (
                              <span className="shrink-0 rounded-pill border border-line px-2 py-0.5 text-3xs font-semibold text-muted">
                                Aus
                              </span>
                            )}
                          </span>
                          <span className="mt-0.5 block text-sm leading-snug text-muted">
                            {ex.pattern === "cardio" ? ex.tag : MUSCLE_LABEL[m.primary]} ·{" "}
                            {g.hantel && modelle.length > 0 && `${g.titel} · `}
                            {!ort && modelle[0] && `${katalogNr(modelle[0])} · `}
                            {modelle[0]?.label ?? (g.hantel && ex.req.includes("weight") ? g.titel : geraetText(ex.req))}
                            {modelle.length > 1 && ` + ${modelle.length - 1} weitere`}
                            {hasVideo ? " · Video" : ""}
                          </span>
                        </span>
                      </Pressable>
                      {!vorschau && ex.custom && (
                        <Pressable
                          onClick={() => {
                            setEditing(ex);
                            setEditorOpen(true);
                          }}
                          aria-label={`${ex.name} bearbeiten`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                        >
                          <Pencil size={16} />
                        </Pressable>
                      )}
                      {!vorschau && ex.pattern !== "cardio" && (
                        <Pressable
                          onClick={() => toggleExerciseDisabled(ex.id)}
                          aria-label={`${ex.name} ${off ? "aktivieren" : "deaktivieren"}`}
                          aria-pressed={off}
                          className={cn(
                            "flex h-11 w-11 shrink-0 items-center justify-center rounded-pill focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
                            off ? "text-warnung" : "text-muted",
                          )}
                        >
                          {off ? <EyeOff size={16} /> : <Eye size={16} />}
                        </Pressable>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })
      )}

      <p className={cn("mb-4 mt-1 px-1 text-sm text-muted", groups.length === 0 && "hidden")}>
        {vorschau
          ? "Suche nach Muskel, Übungstyp, Modellname oder Gerätenummer. "
          : mitHanteln
          ? "Du kannst auch nach „Kurzhantel“ oder „Langhantel“ suchen. "
          : ortSicht
          ? nachGeraet
            ? `${ortSicht.name}: nur Übungen an Geräten. Kamera-Knopf: eigenes Foto vom Gerät. `
            : `Nur Übungen, die ${ortSicht.name} hergibt. `
          : "Graues Quadrat: Gerät fehlt am heutigen Ort. "}
        Übung antippen für Anleitung, Video, Notizen und deinen Verlauf.
      </p>

      {/* Aufwärm-Drills sind kein Teil der filterbaren Übungs-Lib — die Sektion
          erscheint nur im ungefilterten Grundzustand. */}
      {!nurStudio && !q && !patFilter && !muscleFilter && !onlyAvailable && <WarmupCatalogSection />}

      <Sheet
        open={filterBlatt === "muster"}
        onClose={() => setFilterBlatt(null)}
        title="Muster"
      >
        <ul>
          {[null, ...muster].map((p) => {
            const aktiv = patFilter === p;
            return (
              <li key={p ?? "alle"} className="border-b border-line-card last:border-0">
                <Pressable
                  onClick={() => {
                    setPatFilter(p);
                    setFilterBlatt(null);
                  }}
                  aria-pressed={aktiv}
                  className="flex min-h-12 w-full items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                >
                  {!nurStudio && (
                    <span aria-hidden className="w-10 shrink-0">
                      {p && <BewegungsMini id={MUSTER_BILD[p]} className="h-10 w-10" />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 text-base font-semibold text-fg">
                    {p ? PATTERN_LABEL[p] : "Alle Muster"}
                  </span>
                  <span className="text-sm tabular-nums text-muted">
                    {p ? (jeMuster.get(p) ?? 0) : bestand.length}
                  </span>
                  <span className="w-5 shrink-0" aria-hidden>
                    {aktiv && <Check size={18} />}
                  </span>
                </Pressable>
              </li>
            );
          })}
        </ul>
      </Sheet>
      <Sheet
        open={filterBlatt === "muskel"}
        onClose={() => setFilterBlatt(null)}
        title="Muskel"
      >
        <ul>
          {[null, ...muskeln].map((m) => {
            const aktiv = muscleFilter === m;
            return (
              <li key={m ?? "alle"} className="border-b border-line-card last:border-0">
                <Pressable
                  onClick={() => {
                    setMuscleFilter(m);
                    setFilterBlatt(null);
                  }}
                  aria-pressed={aktiv}
                  className="flex min-h-12 w-full items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                >
                  <span className="min-w-0 flex-1 text-base font-semibold text-fg">
                    {m ? MUSCLE_LABEL[m] : "Alle Muskeln"}
                  </span>
                  <span className="w-5 shrink-0" aria-hidden>
                    {aktiv && <Check size={18} />}
                  </span>
                </Pressable>
              </li>
            );
          })}
        </ul>
      </Sheet>

      <Sheet
        open={filterBlatt === "typ"}
        onClose={() => setFilterBlatt(null)}
        title="Übungstyp"
      >
        {[null, ...TYPEN].map((typ) => (
          <Pressable
            key={typ ?? "alle"}
            onClick={() => {
              setTypFilter(typ);
              setFilterBlatt(null);
            }}
            aria-pressed={typFilter === typ}
            className="flex min-h-12 w-full items-center justify-between border-b border-line-card text-left text-base font-semibold text-fg last:border-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          >
            {typ ? UEBUNGSTYP[typ] : "Alle Typen"}
            {typFilter === typ && <Check size={18} aria-hidden />}
          </Pressable>
        ))}
      </Sheet>

      <GuideSheet
        ort={ortSicht}
        modelle={selected ? modelleAmOrt.get(selected.id)?.liste : undefined}
        open={!!selected}
        onClose={() => setAuswahl(null)}
        ex={selected}
      />
      {!nurStudio && (
        <CustomExerciseEditor
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          initial={editing}
        />
      )}
    </div>
  );
}

"use client";

import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ChipToggle } from "@/components/ui/ChipToggle";
import { Kicker } from "@/components/ui/Kicker";
import { Pressable } from "@/components/ui/pressable";
import { Segment } from "@/components/ui/Segment";
import { Sheet } from "@/components/ui/sheet";
import { useTraining } from "@/components/providers/TrainingProvider";
import { LifeFitnessAuswahl } from "@/components/settings/LifeFitnessAuswahl";
import { StudioVerlauf } from "@/components/settings/StudioVerlauf";
import { Toggle } from "@/components/ui/Toggle";
import { EQUIP_LIST, MASCHINEN } from "@/lib/exercises";
import { STUDIO_LF1, durchModelleAbgedeckt, istModell } from "@/lib/life-fitness";
import { gewichtsstufe, hasFuer } from "@/lib/orte";
import { availableExercises } from "@/lib/today-session";
import type { EquipItem } from "@/lib/types";
import { eineJeBewegung } from "@/lib/varianten";
import { muscleOf, MUSCLE_ORDER } from "@/lib/volume";

const stufen = [1.25, 2.5, 5].map((value) => ({
  value, label: `${String(value).replace(".", ",")} kg`,
}));

/**
 * Orte & Geräte — Setup, kein Tagesgeschäft. Das Register wählt nur, WELCHEN
 * Ort du hier bearbeitest; wo du heute trainierst, entscheidet die Heute-Seite
 * („Wo trainierst du heute?“). ATLAS komponiert nur aus Übungen, die der Ort
 * hergibt — ändern sich die Geräte des heutigen Orts, stellt Heute die noch
 * unberührte Einheit neu zusammen.
 */
export function EquipmentSection() {
  const {
    gyms,
    activeGym,
    nurStudio,
    setNurStudio,
    setStudioHanteln,
    hantelStep,
    setHantelStep,
    toggleEquip,
    setOrtGeraete,
    setNurGeraete,
    setNurLifeFitness,
    addGym,
    renameGym,
    removeGym,
    allLib,
    disabledExercises,
    settings,
    setWeightStep,
  } = useTraining();
  const [editId, setEditId] = useState<string | null>(null);
  const [neuerOrt, setNeuerOrt] = useState("");
  const [loeschen, setLoeschen] = useState(false);
  const ort = nurStudio ? activeGym : gyms.find((g) => g.id === editId) ?? activeGym ?? gyms[0] ?? null;

  const stats = useMemo(() => {
    if (!ort) return { count: 0, cov: 0 };
    const has = hasFuer(ort);
    const available = eineJeBewegung(availableExercises(allLib, has, disabledExercises), {
      equip: ort.equip,
    });
    const muscles = new Set<string>();
    available.forEach((e) => {
      const m = muscleOf(e);
      muscles.add(m.primary);
      if (m.secondary) muscles.add(m.secondary);
    });
    return { count: available.length, cov: muscles.size };
  }, [ort, allLib, disabledExercises]);

  if (!ort) return null;
  const heute = ort.id === activeGym?.id;
  const abgedeckt = durchModelleAbgedeckt(ort.equip);
  const weitereAusstattung = EQUIP_LIST.filter((e) => !abgedeckt(e.key));
  const maschinen = MASCHINEN.filter((e) => !abgedeckt(e.key));
  const alleMaschinen = maschinen.every((e) => ort.equip.includes(e.key));
  const weitere = ort.equip.filter((k) => !istModell(k)).length;
  const geraeteChip = (e: EquipItem) => {
    const on = ort.equip.includes(e.key);
    return (
      <ChipToggle
        key={e.key}
        active={on}
        onClick={() => toggleEquip(e.key, ort.id)}
        className="flex min-h-11 items-center gap-1.5 px-4"
      >
        {on && <Check size={16} strokeWidth={2.5} aria-hidden />}
        {e.label}
      </ChipToggle>
    );
  };

  return (
    <section className="mb-4 rounded-card border-dick border-rand bg-surface-1 p-4">
      <Kicker as="h2" className="mb-3">
        Orte & Geräte
      </Kicker>

      {!nurStudio && gyms.length > 1 && (
        <Segment
          label="Ort bearbeiten"
          options={gyms.map((g) => ({
            value: g.id,
            label: g.name,
            ariaLabel: `${g.name}, ${g.equip.length} Geräte`,
          }))}
          value={ort.id}
          onChange={setEditId}
          className="mb-2"
        />
      )}
      {!nurStudio && (
        <p className="mb-4 text-sm leading-relaxed text-muted">
          {heute
            ? "Hier trainierst du heute."
            : `Heute trainierst du in „${activeGym?.name ?? "–"}“. Den Ort wählst du auf der Heute-Seite.`}
        </p>
      )}
      {ort.nurLifeFitness && (
        <div className="mb-4">
          <Toggle
            checked={nurStudio}
            onChange={(an) => {
              setEditId(ort.id);
              setNurStudio(an ? ort.id : null);
            }}
            label="Nur im Studio trainieren"
            hint={nurStudio
              ? "Dein Plan startet direkt in diesem Studio. Schalte diese Option aus, um andere Orte wieder zu nutzen."
              : `Nur die Ausstattung in „${ort.name}“ nutzen. Andere Orte bleiben gespeichert.`}
          />
        </div>
      )}

      <label className="mb-4 block">
        <span className="mb-1.5 block text-3xs font-bold text-muted">
          Name
        </span>
        <input
          key={ort.id + ort.name}
          defaultValue={ort.name}
          maxLength={40}
          onBlur={(e) => {
            if (!e.target.value.trim()) e.target.value = ort.name;
            else if (e.target.value.trim() !== ort.name) renameGym(ort.id, e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="min-h-11 w-full rounded-inner border-dick border-rand bg-surface-1 px-3 py-2.5 text-base text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        />
      </label>

      {!nurStudio && <div className="mb-3">
        <Toggle
          checked={!!ort.nurLifeFitness}
          onChange={(an) => setNurLifeFitness(ort.id, an)}
          label="Nur Life Fitness"
          hint={
            ort.nurLifeFitness
              ? "Frühere Sätze bleiben bei der passenden Übung sichtbar. Die App plant hier ausschließlich mit den gewählten Life-Fitness-Geräten."
              : ort.equip.some(istModell)
                ? "Beim Einschalten bleiben hier nur deine ausgewählten Life-Fitness-Geräte in der Liste."
                : `Beim Einschalten ersetzen die ${STUDIO_LF1.length} Life-Fitness-Geräte der Studiovorlage die bisherige Ausstattung an diesem Ort.`
          }
        />
      </div>}
      <LifeFitnessAuswahl key={ort.id} ort={ort} />
      {nurStudio && (
        <div className="mt-4">
          <Toggle
            checked={!!ort.studioHanteln}
            onChange={setStudioHanteln}
            label="Hantelübungen im Studio"
            hint="Kurz- und Langhanteln mit Hantelbank ergänzen deine Life-Fitness-Maschinen."
          />
        </div>
      )}
      {ort.nurLifeFitness && <StudioVerlauf ort={ort} />}
      {!ort.nurLifeFitness && (
        <>
          <p className="mb-2 text-sm leading-relaxed text-muted">
            Weitere Ausstattung ohne Modellangabe · {weitere} ausgewählt
            {(weitereAusstattung.length < EQUIP_LIST.length || maschinen.length < MASCHINEN.length) && (
              <span className="block text-xs">Deine Life-Fitness-Modelle decken die übrigen Geräte bereits ab.</span>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {weitereAusstattung.map(geraeteChip)}
            {maschinen.length === 1 && geraeteChip(maschinen[0])}
          </div>
          {maschinen.length > 1 && (
            <>
              <div className="mt-4 flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-fg">Kraftgeräte einzeln</p>
                <ChipToggle
                  active={alleMaschinen}
                  onClick={() => setOrtGeraete(maschinen.map((e) => e.key), !alleMaschinen, ort.id)}
                  className="flex min-h-11 items-center gap-1.5 px-4"
                >
                  {alleMaschinen && <Check size={16} strokeWidth={2.5} aria-hidden />}
                  Kraftgeräte
                </ChipToggle>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">{maschinen.map(geraeteChip)}</div>
            </>
          )}
          <div className="mt-4 rounded-inner border-dick border-rand px-3.5 py-3">
            <Toggle
              checked={!!ort.nurGeraete}
              onChange={(on) => setNurGeraete(on, ort.id)}
              label="Nur an Geräten trainieren"
              hint="ATLAS plant mit Maschinen, Kabelzügen und festen Stationen. Für Hantelübungen auf der Bank schalte diese Option aus."
            />
          </div>
        </>
      )}

      <div className="mt-4">
        <p className="text-sm font-medium text-fg">{nurStudio ? "Gewichtsstufe an Maschinen" : "Gewichtsstufe an diesem Ort"}</p>
        <p className="mb-2 mt-0.5 text-xs leading-relaxed text-muted">
          {ort.nurLifeFitness
            ? "Gilt für alle Life-Fitness-Maschinen hier. Vorschläge, Aufwärmsätze und die Plus- und Minustasten nutzen diese Stufe."
            : "Wähle den kleinsten Gewichtssprung für Vorschläge und die Plus- und Minustasten."}
        </p>
        <Segment
          label="Gewichtsstufe an diesem Ort"
          options={stufen}
          value={gewichtsstufe(ort, settings)}
          onChange={(stufe) => setWeightStep(stufe, ort.id)}
        />
      </div>
      {hantelStep !== undefined && (
        <div className="mt-4">
          <p className="mb-2 text-sm font-medium text-fg">Gewichtsstufe für Hanteln</p>
          <Segment
            label="Gewichtsstufe für Hanteln"
            options={stufen}
            value={hantelStep}
            onChange={setHantelStep}
          />
        </div>
      )}

      <p className="mt-3 flex items-center justify-between gap-2 rounded-inner bg-surface-0 px-3 py-2.5 text-sm text-muted">
        <span>
          <span className="font-semibold tabular-nums text-fg">{stats.count}</span>{" "}
          {stats.count === 1 ? "Kraftübung" : "Kraftübungen"}
        </span>
        <span>
          <span className="font-semibold tabular-nums text-fg">{stats.cov}</span>/{MUSCLE_ORDER.length}{" "}
          Muskelgruppen
        </span>
      </p>

      {!nurStudio && gyms.length > 1 && (
        <Pressable
          onClick={() => setLoeschen(true)}
          className="mt-3 flex min-h-11 items-center rounded-pill text-sm font-semibold text-gefahr focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
        >
          {`„${ort.name}“ löschen`}
        </Pressable>
      )}

      {!nurStudio && <div className="mt-5 border-t border-line-card pt-4">
        <Kicker className="mb-2">Neuer Ort</Kicker>
        <div className="flex gap-2">
          <input
            value={neuerOrt}
            onChange={(e) => setNeuerOrt(e.target.value)}
            maxLength={40}
            placeholder="z. B. Hotel"
            aria-label="Neuen Ort anlegen"
            className="min-h-11 min-w-0 flex-1 rounded-inner border-dick border-rand bg-surface-1 px-3 py-2 text-base text-fg placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
          />
          <Button
            variant="secondary"
            disabled={!neuerOrt.trim()}
            onClick={() => {
              if (!neuerOrt.trim()) return;
              setEditId(addGym(neuerOrt));
              setNeuerOrt("");
            }}
          >
            Anlegen
          </Button>
        </div>
      </div>}

      <Sheet open={!nurStudio && loeschen} onClose={() => setLoeschen(false)} title={`„${ort.name}“ löschen?`}>
        <p className="mb-4 text-sm leading-relaxed text-muted">
          Der Ort und seine Geräteliste verschwinden. Gespeicherte Einheiten bleiben,
          wie sie sind.
        </p>
        <div className="flex flex-col gap-2 pb-2">
          <Button
            variant="danger"
            full
            onClick={() => {
              removeGym(ort.id);
              setEditId(null);
              setLoeschen(false);
            }}
          >
            Ort löschen
          </Button>
          <Button variant="ghost" full onClick={() => setLoeschen(false)}>
            Abbrechen
          </Button>
        </div>
      </Sheet>
    </section>
  );
}

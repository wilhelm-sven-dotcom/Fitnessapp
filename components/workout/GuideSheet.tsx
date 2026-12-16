"use client";

import { ChevronLeft, ChevronRight, Pencil, Trash2, Wrench, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { UebungsBild } from "@/components/workout/UebungsBild";
import { Ausfuehrung } from "@/components/workout/Ausfuehrung";
import { Button } from "@/components/ui/Button";
import { MyologieFigur } from "@/components/phasen/MyologieFigur";
import { GeraetFotoAktionen } from "@/components/geraete/GeraetFotoAktionen";
import { GeraeteMerker } from "@/components/geraete/GeraeteMerker";
import { geraeteschluessel } from "@/lib/geraetewerte";
import { useTraining } from "@/components/providers/TrainingProvider";
import { PATTERN_LABEL } from "@/lib/exercises";
import type { MyologieStufe } from "@/lib/heat";
import { katalogNr, modellBild, modelleFuer, type Modell } from "@/lib/life-fitness";
import { geraetVon } from "@/lib/geraete";
import { MUSCLE_LABEL, muscleOf } from "@/lib/volume";
import { GuideVerlauf } from "@/components/workout/GuideVerlauf";
import { VideoLinkEditor } from "@/components/workout/VideoLinkEditor";
import { Pressable } from "@/components/ui/pressable";
import { Segment } from "@/components/ui/Segment";
import { Sheet } from "@/components/ui/sheet";
import { useOffline } from "@/lib/use-offline";
import { youtubeEmbedUrl } from "@/lib/youtube";
import type { Exercise, GymProfile, Muscle } from "@/lib/types";

type Reiter = "anleitung" | "verlauf";

/** In der Vorschau sind Bearbeiten, Foto-Upload und Verlauf ausgeblendet.
 *  Blättern ändert nur den lokalen Index, nie den aktiven Trainingsstand. */
export interface PlanVorschau {
  itemId: string;
  index: number;
  anzahl: number;
  ziel: string;
  why: string;
  vergleich?: { zuletzt: string; heute: string };
  vergleichAlt?: string;
  aktualisiert: boolean;
  wechseln: (index: number) => void;
}

function VorschauNavigation({ plan, schliessen }: { plan: PlanVorschau; schliessen: () => void }) {
  const { index, anzahl, wechseln } = plan;
  if (plan.aktualisiert)
    return (
      <div className="space-y-2">
        <p className="text-sm text-fg" role="status">
          Der Plan wurde inzwischen aktualisiert.
        </p>
        <Button full onClick={schliessen}>
          Zum aktuellen Plan
        </Button>
      </div>
    );
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="secondary"
        className="gap-1 px-2.5 text-sm"
        disabled={index === 0}
        aria-label="Vorherige Übung"
        onClick={() => wechseln(index - 1)}
      >
        <ChevronLeft size={17} aria-hidden /> Zurück
      </Button>
      <span
        className="whitespace-nowrap text-sm font-bold tabular-nums text-muted"
        aria-live="polite"
        aria-atomic
      >
        <span className="sr-only">Übung </span>
        {index + 1} von {anzahl}
      </span>
      {index + 1 < anzahl ? (
        <Button
          type="button"
          className="gap-1 px-3 text-sm"
          aria-label="Nächste Übung"
          onClick={() => wechseln(index + 1)}
        >
          Weiter <ChevronRight size={17} aria-hidden />
        </Button>
      ) : (
        <Button type="button" className="px-3 text-sm" onClick={schliessen}>
          Zum Plan
        </Button>
      )}
    </div>
  );
}

export function GuideSheet({
  open,
  onClose,
  ex,
  modelle,
  ort,
  plan,
  startTab = "anleitung",
}: {
  open: boolean;
  onClose: () => void;
  ex: Exercise | null;
  /** Im Katalog kann ein anderer Ort als der aktive ausgewählt sein. */
  modelle?: Modell[];
  ort?: GymProfile | null;
  plan?: PlanVorschau;
  /** Aus dem Fortschritt kommend: direkt den Verlauf zeigen. */
  startTab?: Reiter;
}) {
  const { equip, activeGym, exerciseVideos, setExerciseVideo, exerciseNotes, setExerciseNote, settings } =
    useTraining();
  const [tab, setTab] = useState<Reiter>(startTab);
  useEffect(() => {
    if (open) setTab(startTab);
  }, [open, startTab, ex?.id]);
  // Muskelkarte: Hauptmuskel volle Stufe, Nebenmuskel halbe.
  const stufen = useMemo(() => {
    const m = new Map<Muscle, MyologieStufe>();
    if (!ex) return m;
    const { primary, secondary } = muscleOf(ex);
    m.set(primary, 4);
    if (secondary && secondary !== primary) m.set(secondary, 2);
    return m;
  }, [ex]);

  // Clip resolution, highest priority first: a user-pasted YouTube link (shown
  // as an embed), then the exercise's own `videoUrl` (YouTube → embed, else an
  // mp4), then a drop-in file `/exercise-media/<id>.mp4` (probed per exercise —
  // drop a file in and it appears, no code change).
  const userUrl = ex ? exerciseVideos[ex.id] : undefined;
  const userNote = ex ? exerciseNotes[ex.id] : undefined;
  // Offline rendert ein YouTube-iframe nur einen leeren Block → Steps-first.
  const offline = useOffline();
  const embedUrl = offline ? null : (youtubeEmbedUrl(userUrl) ?? youtubeEmbedUrl(ex?.videoUrl));
  const nativeSrc =
    !open || !ex || embedUrl || youtubeEmbedUrl(ex.videoUrl)
      ? undefined
      : (ex.videoUrl ?? (plan ? undefined : `/exercise-media/${ex.id}.mp4`));

  // BEWUSST kein Spotify-Auto-Resume nach dem YouTube-Guide mehr: ob die
  // Musik weiterläuft, entscheidet der Nutzer (Play im Now-Playing-Widget).

  const [clip, setClip] = useState<string>();
  const hasVideo = !!embedUrl || (!!nativeSrc && clip === nativeSrc);
  useEffect(() => {
    if (!nativeSrc) return;
    const controller = new AbortController();
    fetch(nativeSrc, { method: "HEAD", signal: controller.signal })
      .then((r) => {
        if (!controller.signal.aborted) setClip(r.ok ? nativeSrc : undefined);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [nativeSrc]);

  // Inline editor for the per-exercise aid note (z. B. „Unterstützungsband").
  const [noteEditing, setNoteEditing] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  useEffect(() => {
    setNoteEditing(false);
    setNoteDraft("");
  }, [ex?.id]);

  // Leerer Entwurf löscht die Notiz (setExerciseNote trimmt/entfernt bei leer).
  const saveNote = () => {
    if (!ex) return;
    setExerciseNote(ex.id, noteDraft);
    setNoteEditing(false);
  };

  const geraet = geraetVon(ex);
  const geraeteOrt = ort === undefined ? activeGym : ort;
  const modelleHier = modelle?.length ? modelle : ex ? modelleFuer(ex, ort?.equip ?? equip) : [];
  const muskeln = ex && muscleOf(ex);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={ex?.name}
      scrollKey={plan?.itemId}
      footer={plan && <VorschauNavigation plan={plan} schliessen={onClose} />}
    >
      {ex && muskeln && (
        <>
          {plan ? (
            <p className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 text-sm text-muted">
              <span className="font-bold tabular-nums text-accent-ink">{plan.ziel}</span>
              <span>{ex.pattern === "cardio" ? ex.tag : MUSCLE_LABEL[muskeln.primary]}</span>
            </p>
          ) : (
            <Segment
              label="Ansicht"
              options={[
                { value: "anleitung", label: "Anleitung" },
                { value: "verlauf", label: "Verlauf" },
              ]}
              value={tab}
              onChange={(v) => setTab(v as Reiter)}
              className="mb-3"
            />
          )}
          {!plan && tab === "verlauf" && <GuideVerlauf ex={ex} ort={ort === undefined ? activeGym : ort} />}
          {(plan || tab === "anleitung") && (
            <>
              <UebungsBild
                key={`${plan?.itemId ?? ""}-${ex.id}-${modelleHier[0]?.key ?? ""}`}
                ex={ex}
                modelle={modelleHier}
                merker={geraeteOrt ? m => (
                  <GeraeteMerker key={geraeteschluessel(geraeteOrt.id, m.key, ex.id)}
                    ex={ex} ort={geraeteOrt} modell={m} nurLesen={!!plan} />
                ) : undefined}
                animation={settings.zoetrope !== false}
              />
              {plan?.vergleich && !plan.aktualisiert && (
                <div className="mb-3 rounded-inner bg-surface-2 px-3 py-2.5 text-sm tabular-nums">
                  <p className="font-bold text-fg">Ziel pro Satz · {plan.vergleich.heute}</p>
                  <p className="mt-1 break-words text-muted">Zuletzt · {plan.vergleich.zuletzt}</p>
                </div>
              )}
              {plan?.vergleichAlt && !plan.aktualisiert && (
                <div className="mb-3 rounded-inner bg-surface-2 px-3 py-2.5 text-sm">
                  <p className="font-bold text-fg">Früheres Gerät · nur zum Vergleich</p>
                  <p className="mt-1 break-words tabular-nums text-muted">{plan.vergleichAlt}</p>
                  <p className="mt-1 text-fg">Die Übersetzung kann abweichen. Teste die neue Station mit wenig Gewicht.</p>
                </div>
              )}
              <Ausfuehrung ex={ex} why={plan?.why} notiz={plan ? userNote : undefined} />
              {(!plan || modelleHier.length > 1) && modelleHier.length > 0 && (
                <div className="mb-3 space-y-2">
                  <h4 className="text-sm font-bold text-fg">Passende Geräte</h4>
                  {modelleHier.map((m) => (
                    <a
                      key={m.key}
                      href={m.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 text-sm font-bold text-fg"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className="h-14 w-16 shrink-0 rounded-kachel bg-white object-contain"
                        src={modellBild(m)}
                        alt=""
                        loading="lazy"
                      />
                      <span>
                        <span className="block text-xs font-medium text-muted">
                          Life Fitness · {katalogNr(m)} {m.code}
                        </span>
                        <span className="underline underline-offset-4">{m.label}</span>
                      </span>
                    </a>
                  ))}
                </div>
              )}
              {!plan && geraet && <GeraetFotoAktionen geraet={geraet} />}
              {!plan && (
                <div className="my-3 flex items-center gap-3">
                  <div className="flex shrink-0 gap-1" aria-hidden>
                    <div className="w-10">
                      <MyologieFigur seite="vorn" stufen={stufen} />
                    </div>
                    <div className="w-10">
                      <MyologieFigur seite="hinten" stufen={stufen} />
                    </div>
                  </div>
                  <p className="min-w-0 text-sm leading-snug text-muted">
                    <span className="font-semibold text-fg">{MUSCLE_LABEL[muskeln.primary]}</span>
                    {muskeln.secondary && muskeln.secondary !== muskeln.primary
                      ? ` · ${MUSCLE_LABEL[muskeln.secondary]}`
                      : ""}
                    <br />
                    {PATTERN_LABEL[ex.pattern]}
                  </p>
                </div>
              )}
              {hasVideo &&
                (embedUrl ? (
                  <div className="mb-3 flex justify-center">
                    <div
                      className="overflow-hidden rounded-card border border-line-card bg-surface-0"
                      style={{ height: "min(60vh, 480px)", aspectRatio: "9 / 16" }}
                    >
                      <iframe
                        src={embedUrl}
                        title={`YouTube-Video: ${ex.name}`}
                        className="h-full w-full"
                        style={{ border: 0 }}
                        loading="lazy"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                        allowFullScreen
                      />
                    </div>
                  </div>
                ) : (
                  <video
                    src={nativeSrc}
                    className="mb-3 w-full rounded-card border border-line-card bg-surface-0"
                    loop
                    muted
                    playsInline
                    autoPlay
                    controls
                  />
                ))}

              {!plan && (
                <>
                  <div className="mb-3">
                    <VideoLinkEditor
                      key={ex.id}
                      url={userUrl}
                      offline={offline}
                      prominent={!hasVideo && !userUrl}
                      onChange={(u) => setExerciseVideo(ex.id, u)}
                    />
                  </div>
                  {/* Hilfsmittel-/Ausführungs-Notiz pro Übung — der Coach berücksichtigt sie. */}
                  <div className="mb-3">
                    {noteEditing ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          autoComplete="off"
                          autoFocus
                          maxLength={120}
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveNote();
                          }}
                          placeholder="z. B. Unterstützungsband, Gurte, 20-kg-Band"
                          className="min-w-0 flex-1 rounded-card bg-surface-2 px-3 py-2.5 text-base text-fg placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                        />
                        <Pressable
                          type="button"
                          onClick={saveNote}
                          className="shrink-0 rounded-card bg-strong px-4 py-2.5 text-sm font-medium text-on-strong"
                        >
                          Speichern
                        </Pressable>
                        <Pressable
                          type="button"
                          onClick={() => setNoteEditing(false)}
                          aria-label="Abbrechen"
                          className="shrink-0 rounded-card bg-surface-2 px-3 py-2.5 text-muted"
                        >
                          <X size={16} />
                        </Pressable>
                      </div>
                    ) : userNote ? (
                      <div className="flex items-center gap-2 text-xs text-muted">
                        <Wrench size={14} className="shrink-0 text-accent-ink" />
                        <span className="min-w-0 flex-1 break-words">
                          <span className="text-fg">Hilfsmittel:</span> {userNote}
                        </span>
                        <Pressable
                          type="button"
                          onClick={() => {
                            setNoteDraft(userNote);
                            setNoteEditing(true);
                          }}
                          aria-label="Hilfsmittel ändern"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted"
                        >
                          <Pencil size={14} />
                        </Pressable>
                        <Pressable
                          type="button"
                          onClick={() => setExerciseNote(ex.id, null)}
                          aria-label="Hilfsmittel entfernen"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted"
                        >
                          <Trash2 size={14} />
                        </Pressable>
                      </div>
                    ) : (
                      <Pressable
                        type="button"
                        onClick={() => {
                          setNoteDraft("");
                          setNoteEditing(true);
                        }}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-2 text-sm text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                      >
                        <Wrench size={14} /> Hilfsmittel notieren
                      </Pressable>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}

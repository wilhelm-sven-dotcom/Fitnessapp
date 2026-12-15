"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Plus, ShieldCheck, Star, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { BeforeAfter } from "@/components/progress/BeforeAfter";
import { BodyEntrySheet } from "@/components/fortschritt/BodyEntrySheet";
import { PhotoImg } from "@/components/progress/PhotoImg";
import { TrendChart, type TrendPoint } from "@/components/progress/TrendChart";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Segment } from "@/components/ui/Segment";
import { ansicht, fotoPaar, fotoZeitraum, type Foto, type Zeitraum } from "@/lib/fotovergleich";
import { Readout } from "@/components/ui/Readout";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { fmtDateShort, fmtDelta } from "@/lib/format";
import { SPRING } from "@/lib/motion";
import { prTimeline } from "@/lib/records";
import { toast } from "@/lib/toast";
import { weekStartMon } from "@/lib/zeit";
import { cn } from "@/lib/utils";

/** 87.5 → "87,5" (deutsches Komma, wie Readout). */
const fmtKg = (w: number) => String(w).replace(".", ",");

/** "−4,2 kg" mit deutschem Komma; null ohne beide Gewichte. */
function kgDelta(a?: number, b?: number): string | null {
  if (a == null || b == null) return null;
  return fmtDelta(b - a, "kg");
}

function BodyCard({ label, unit, points }: { label: string; unit: string; points: TrendPoint[] }) {
  const latest = points[points.length - 1].value;
  const delta = points.length > 1 ? latest - points[0].value : 0;
  return (
    <Card>
      <div className="flex items-end justify-between">
        <div>
          <Readout
            value={latest}
            unit={unit}
            decimals={unit === "kg" ? 1 : 0}
            count={false}
            size="md"
          />
          <p className="mt-0.5 text-xs text-muted">{label}</p>
        </div>
        {points.length > 1 && (
          <span className="text-sm tabular-nums text-muted">{fmtDelta(delta, unit)}</span>
        )}
      </div>
      <div className="mt-2">
        <TrendChart points={points} />
      </div>
    </Card>
  );
}

/** Körper: Gewicht & Bauchumfang als Kurven, Fortschrittsfotos als
 *  Vorher/Nachher-Regler und die Timeline mit den Meilensteinen dazwischen. */
export function BodyTab() {
  const { body, log, deleteBodyMetric } = useTraining();
  const reduce = useReducedMotion();
  const [entryOpen, setEntryOpen] = useState(false);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  // Kurven-Punkte mit Datum (Zeitachse) und fertigem Readout-Text.
  const weightSeries = body
    .filter((m) => m.weightKg != null)
    .map((m) => ({
      date: m.date,
      value: m.weightKg as number,
      label: `${fmtKg(m.weightKg as number)} kg`,
    }));
  const waistSeries = body
    .filter((m) => m.waistCm != null)
    .map((m) => ({
      date: m.date,
      value: m.waistCm as number,
      label: `${fmtKg(m.waistCm as number)} cm`,
    }));

  // Aufsteigend (Provider sortiert so); Fotos sind die Timeline-Anker.
  const photos = useMemo(
    () => body.filter((b): b is Foto => !!b.photoId && Number.isFinite(Date.parse(b.date))),
    [body],
  );
  const [zeitraum, setZeitraum] = useState<Zeitraum>("anfang");
  const [paar, setPaar] = useState<{ a: string; b: string }>();
  const vergleich = useMemo(() => fotoPaar(photos, zeitraum, paar), [photos, zeitraum, paar]);
  const before = vergleich?.a;
  const after = vergleich?.b;
  const choose = (index: number, seite: "a" | "b") => {
    const sel = photos[index];
    const other = seite === "a" ? after : before;
    const passend =
      other &&
      other.photoId !== sel.photoId &&
      (seite === "a" ? other.date > sel.date : other.date < sel.date);
    const a = seite === "a" ? sel : passend ? other : photos[0];
    const b = seite === "b" ? sel : passend ? other : photos[photos.length - 1];
    if (a.photoId !== b.photoId) setPaar({ a: a.photoId, b: b.photoId });
  };

  // Meilensteine je Trainingswoche (Montag-Bucket): Rekorde + Prüfungen.
  const prWeeks = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of prTimeline(log)) {
      const k = weekStartMon(new Date(e.date)).getTime();
      m.set(k, (m.get(k) ?? 0) + 1);
    }
    return m;
  }, [log]);
  const examWeeks = useMemo(
    () => new Set(log.filter((s) => s.isExam).map((s) => weekStartMon(new Date(s.date)).getTime())),
    [log],
  );

  const delta = before && after ? kgDelta(before.weightKg, after.weightKg) : null;

  return (
    <div>
      <Pressable
        onClick={() => setEntryOpen(true)}
        className="mb-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-pill bg-surface-2 py-2.5 text-sm font-medium text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
      >
        <Plus size={16} /> Körperdaten eintragen
      </Pressable>
      <BodyEntrySheet open={entryOpen} onClose={() => setEntryOpen(false)} />

      {(weightSeries.length > 0 || waistSeries.length > 0) && (
        <div className="mb-4 space-y-3">
          {weightSeries.length > 0 && (
            <BodyCard label="Körpergewicht" unit="kg" points={weightSeries} />
          )}
          {waistSeries.length > 0 && (
            <BodyCard label="Bauchumfang" unit="cm" points={waistSeries} />
          )}
        </div>
      )}

      {vergleich && before && after ? (
        <Card className="mb-4 space-y-3">
          <h3 className="font-display text-xl font-extrabold">Fotovergleich</h3>
          <Segment<Zeitraum>
            label="Fotovergleich mit dem letzten Bild gleicher Ansicht"
            value={vergleich.manuell ? undefined : zeitraum}
            options={[
              { value: "anfang", label: "Start" },
              { value: "vier", label: "≈ 4 Wochen" },
              { value: "vorher", label: "Letztes Paar" },
            ]}
            className="[&_button]:px-0.5 [&_button]:text-xs"
            onChange={(v) => {
              setPaar(undefined);
              setZeitraum(v);
            }}
          />
          <p className="text-sm text-muted" role="status">
            {vergleich.manuell ? "Eigene Auswahl" : "Automatische Auswahl"}
            {" · "}
            {!ansicht(before) || !ansicht(after)
              ? "Bitte prüfe, ob die Perspektive übereinstimmt."
              : before.photoView === after.photoView
                ? ansicht(before)?.label
                : "Unterschiedliche Perspektiven"}
          </p>
          <BeforeAfter
            key={before.photoId + after.photoId}
            beforeId={before.photoId}
            afterId={after.photoId}
            beforeLabel={"A · " + fmtDateShort(before.date)}
            afterLabel={"B · " + fmtDateShort(after.date)}
          />
          <p className="text-center text-sm font-bold tabular-nums text-fg">
            {fotoZeitraum(before, after)}
            {delta && " · " + delta}
            {before.waistCm != null &&
              after.waistCm != null &&
              " · Bauch " + fmtDelta(after.waistCm - before.waistCm, "cm")}
          </p>
          <p className="text-xs leading-relaxed text-muted">
            Ziehe die Trennlinie zum Vergleichen. Über A und B im Verlauf wählst du zwei Fotos
            selbst aus.
          </p>
        </Card>
      ) : photos.length > 1 ? (
        <Card className="mb-4 text-sm">
          Für den automatischen Vergleich fehlen zwei Bilder mit derselben Ansicht. Wähle im Verlauf
          ein früheres Bild mit A und ein neueres mit B.
        </Card>
      ) : photos.length === 1 && photos[0].photoId ? (
        <div>
          <PhotoImg id={photos[0].photoId} className="mb-2 w-full rounded-card" />
          <p className="mb-5 text-center text-xs text-muted">
            Dein erstes Foto. Wähle für den Vergleich beim nächsten Mal dieselbe Ansicht.
          </p>
        </div>
      ) : body.length === 0 ? (
        <EmptyState
          bild="koerper-leer"
          title="Noch keine Körperdaten"
          description="Halte Gewicht, Bauchumfang und ein Ausgangsfoto fest — künftige Vergleiche zeigen den Fortschritt, den die Waage verschweigt."
          action={<Button onClick={() => setEntryOpen(true)}>Ersten Eintrag erfassen</Button>}
        />
      ) : null}

      {body.length > 0 && (
        <Card className="mb-3">
          <p className="mb-3 font-mono text-3xs font-bold text-muted">Timeline</p>
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {[...body].reverse().map((m, ri) => {
                const i = body.length - 1 - ri; // Index im aufsteigenden Array
                const prev = body[i - 1];
                const d = kgDelta(prev?.weightKg, m.weightKg);
                const wk = weekStartMon(new Date(m.date)).getTime();
                const prs = prWeeks.get(wk) ?? 0;
                const exam = examWeeks.has(wk);
                const pIdx = m.photoId ? photos.findIndex((p) => p.photoId === m.photoId) : -1;
                const delKey = m.date + ri;
                return (
                  <motion.div
                    key={delKey}
                    layout={reduce ? false : true}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
                    transition={SPRING.panel}
                    className="flex flex-wrap items-center gap-2"
                  >
                    {m.photoId ? (
                      <PhotoImg id={m.photoId} className="h-12 w-12 shrink-0 rounded-inner" />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-card bg-surface-2">
                        <span className="font-mono text-xs text-faint">kg</span>
                      </div>
                    )}
                    <div className="min-w-20 flex-1">
                      <p className="text-sm font-medium text-fg">
                        {fmtDateShort(m.date)}
                        {m.weightKg != null && (
                          <span className="font-mono tabular-nums"> · {fmtKg(m.weightKg)} kg</span>
                        )}
                        {d && <span className="ml-1 font-mono text-xs text-muted">({d})</span>}
                      </p>
                      {pIdx >= 0 && (
                        <p className="text-xs text-muted">{ansicht(m)?.label ?? "Ohne Ansicht"}</p>
                      )}
                      {(prs > 0 || exam) && (
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                          {exam && (
                            <span className="flex items-center gap-1 rounded-pill bg-surface-2 px-2 py-0.5 text-accent-ink">
                              <ShieldCheck size={12} /> Prüfung
                            </span>
                          )}
                          {prs > 0 && (
                            <span className="flex items-center gap-1 rounded-pill bg-surface-2 px-2 py-0.5 text-muted">
                              <Star size={12} className="text-accent-ink" />
                              {prs === 1 ? "1 Rekord" : `${prs} Rekorde`} in der Woche
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    {pIdx >= 0 && photos.length >= 2 && (
                      <div className="flex shrink-0 gap-1">
                        <Pressable
                          onClick={() => choose(pIdx, "a")}
                          disabled={pIdx === photos.length - 1}
                          aria-pressed={before?.photoId === m.photoId}
                          aria-label="Als Vorher-Bild setzen"
                          className={cn(
                            "h-11 w-11 rounded-pill disabled:opacity-40 font-mono text-sm font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
                            before?.photoId === m.photoId
                              ? "bg-strong text-on-strong"
                              : "bg-surface-2 text-muted",
                          )}
                        >
                          A
                        </Pressable>
                        <Pressable
                          onClick={() => choose(pIdx, "b")}
                          disabled={pIdx === 0}
                          aria-pressed={after?.photoId === m.photoId}
                          aria-label="Als Nachher-Bild setzen"
                          className={cn(
                            "h-11 w-11 rounded-pill disabled:opacity-40 font-mono text-sm font-bold focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus",
                            after?.photoId === m.photoId
                              ? "bg-accent text-on-accent"
                              : "bg-surface-2 text-muted",
                          )}
                        >
                          B
                        </Pressable>
                      </div>
                    )}
                    {confirmDel === delKey ? (
                      <Pressable
                        onClick={() => {
                          setConfirmDel(null);
                          void deleteBodyMetric(i)
                            .then(() => toast("Eintrag gelöscht."))
                            .catch(() =>
                              toast("Eintrag konnte nicht gelöscht werden.", { kind: "error" }),
                            );
                        }}
                        className="flex min-h-11 shrink-0 items-center rounded-pill px-3 text-sm font-semibold text-status-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                      >
                        Löschen?
                      </Pressable>
                    ) : (
                      <Pressable
                        onClick={() => setConfirmDel(delKey)}
                        aria-label="Eintrag löschen"
                        className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus"
                      >
                        <Trash2 size={14} />
                      </Pressable>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </Card>
      )}

      <p className="mt-4 text-center text-xs leading-relaxed text-faint">
        Fotos bleiben auf deinem Gerät — und in deiner privaten Cloud, wenn du angemeldet bist.
      </p>
    </div>
  );
}

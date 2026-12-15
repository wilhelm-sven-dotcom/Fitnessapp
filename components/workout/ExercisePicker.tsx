"use client";

import { BookOpen, Check } from "lucide-react";
import { useState } from "react";
import { bewegungKey, eineJeBewegung } from "@/lib/varianten";
import { VariantenSchalter } from "@/components/workout/VariantenSchalter";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Pressable } from "@/components/ui/pressable";
import { GuideSheet } from "@/components/workout/GuideSheet";
import { Sheet } from "@/components/ui/sheet";
import { katalogNr, modellBild, modelleFuer, modellSuche } from "@/lib/life-fitness";
import { cn } from "@/lib/utils";
import type { Exercise } from "@/lib/types";

export function ExercisePicker({
  open,
  onClose,
  pool,
  currentId,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  pool: Exercise[];
  currentId: string;
  onPick: (id: string) => void;
}) {
  const { equip, log, activeGym } = useTraining();
  const [varianten, setVarianten] = useState(false);
  const [vorschau, setVorschau] = useState<Exercise | null>(null);
  const [suche, setSuche] = useState("");
  const wort = suche.trim().toLowerCase();
  // Während einer Eingabe sind mehrere Picker für Tausch oder Ergänzung
  // gemountet. Modelle und Verlauf erst beim tatsächlichen Öffnen lesen.
  const alleTreffer = !open ? [] : pool.flatMap((opt) => {
    const alle = modelleFuer(opt, equip);
    const modell = wort ? alle.find((m) => modellSuche(m, wort)) : alle[0];
    if (wort && !modell && ![opt.name, opt.tag].some((t) => t.toLowerCase().includes(wort)))
      return [];
    return [{ opt, modell: modell ?? alle[0] }];
  });
  // Beim Tauschen sind die direkten Alternativen zum aktuellen Gerät
  // sofort erreichbar. Die übrigen Bewegungen erscheinen je einmal.
  const auswahl = new Set(eineJeBewegung(alleTreffer.map(({ opt }) => opt), {
    log, ort: activeGym?.name, ortId: activeGym?.id, equip,
  }));
  const kompakt = alleTreffer.filter(({ opt }) =>
    auswahl.has(opt) || bewegungKey(opt.id) === bewegungKey(currentId)
  );
  const treffer = varianten ? alleTreffer : kompakt;
  function schliessen() {
    setVarianten(false);
    setSuche("");
    onClose();
  }
  return (
    <>
      <Sheet open={open} onClose={schliessen} title="Übung wählen">
        {pool.length > 0 && (
          <input
            type="search"
            aria-label="Übung oder Gerät suchen"
            placeholder="Übung, Gerät oder Nummer"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            className="mb-3 min-h-11 w-full rounded-pill border border-line bg-surface-1 px-4 text-base text-fg focus-visible:ring-2 focus-visible:ring-fokus"
          />
        )}
        <VariantenSchalter
          anzahl={alleTreffer.length - kompakt.length}
          offen={varianten}
          umschalten={() => setVarianten((v) => !v)}
        />
        {!treffer.length && (
          <p className="py-2 text-sm text-muted">
            {wort
              ? "Keine Treffer. Ändere die Suche."
              : "An diesem Ort sind keine weiteren Übungen verfügbar."}
          </p>
        )}
        <div className="space-y-1.5">
          {treffer.map(({ opt, modell }) => {
            const active = opt.id === currentId;
            return (
              <div key={opt.id} className="flex items-center gap-1">
                <Pressable
                  onClick={() => {
                    onPick(opt.id);
                    schliessen();
                  }}
                  className={cn(
                    "flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-card bg-surface-2 px-2.5 py-3 text-left focus:outline-none",
                    active && "ring-2 ring-inset ring-accent",
                  )}
                >
                  {modell && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={modellBild(modell)}
                      alt=""
                      loading="lazy"
                      className="h-14 w-14 shrink-0 rounded-kachel bg-white object-contain"
                    />
                  )}
                  <span className="min-w-0 flex-1 text-sm text-fg">
                    <span className="break-words font-bold" data-testid="picker-row-name">
                      {opt.name}
                    </span>
                    {!modell && <span className="block text-xs text-muted">{opt.tag}</span>}
                    {modell && (
                      <span className="block text-xs text-muted">
                        {katalogNr(modell)} · {modell.label}
                      </span>
                    )}
                  </span>
                  {active ? <Check size={16} className="shrink-0 text-accent-ink" /> : null}
                </Pressable>
                <Pressable
                  type="button"
                  aria-label={`Anleitung für ${opt.name}`}
                  aria-haspopup="dialog"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-accent-ink"
                  onClick={() => setVorschau(opt)}
                >
                  <BookOpen size={19} aria-hidden />
                </Pressable>
              </div>
            );
          })}
        </div>
      </Sheet>
      <GuideSheet open={!!vorschau} ex={vorschau} onClose={() => setVorschau(null)} />
    </>
  );
}

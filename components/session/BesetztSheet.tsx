"use client";

import { ArrowDown, Clock3 } from "lucide-react";
import { BewegungsBild } from "@/components/bewegung/BewegungsBild";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import type { Verschiebung } from "@/lib/besetzt";
import { hatBewegung } from "@/lib/bewegung";

export function BesetztSheet({
  open,
  vorschlag,
  onClose,
  onWeiter,
  onSwap,
}: {
  open: boolean;
  vorschlag: Verschiebung | null;
  onClose: () => void;
  onWeiter: () => void;
  onSwap?: () => void;
}) {
  return (
    <Sheet title="Gerät belegt" open={open} onClose={onClose}>
      {vorschlag ? (
        <div className="space-y-3">
          <div className="rounded-inner bg-surface-2 p-3">
            <p className="text-sm font-bold text-accent-ink">
              {vorschlag.jetzt.length > 1 ? "Zuerst dein Supersatz" : "Jetzt vorziehen"}
            </p>
            {vorschlag.jetzt.map((ex) => (
              <div key={ex.id} className="mt-1 flex items-center gap-3">
                {hatBewegung(ex.id) && (
                  <div
                    aria-hidden
                    className="aspect-bild w-20 shrink-0 overflow-hidden rounded-kachel border border-line"
                  >
                    <BewegungsBild id={ex.id} klein steht />
                  </div>
                )}
                <p className="min-w-0 break-words font-display font-extrabold text-fg">{ex.name}</p>
              </div>
            ))}
            <p className="mt-3 flex items-center gap-2 text-sm font-medium text-muted">
              <ArrowDown size={16} aria-hidden /> Danach zurück zu
            </p>
            <p className="font-display font-extrabold text-fg">{vorschlag.spaeter.name}</p>
          </div>
          {vorschlag.erneut && (
            <p className="text-sm font-bold text-warnung">
              Prüfe zuerst, ob die andere Station wieder frei ist.
            </p>
          )}
          <p className="text-sm leading-relaxed text-fg">
            {vorschlag.getrennt &&
              "Der Supersatz endet. Trainiere einzeln mit voller Satzpause weiter. "}
            Alle Einträge bleiben erhalten.
            {vorschlag.aufwaermen &&
              " Wärme dich an der neuen Station zuerst mit leichtem Gewicht auf."}
          </p>
          <Button full onClick={onWeiter}>
            <Clock3 size={18} aria-hidden /> Reihenfolge ändern
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-fg">
            Im Plan ist keine passende Übung an einer anderen Station offen.{" "}
            {onSwap
              ? "Du kannst für heute eine andere Übung wählen."
              : "Warte, bis das Gerät frei ist. Deine bisherigen Sätze bleiben erhalten."}
          </p>
          {onSwap && (
            <Button full aria-haspopup="dialog" onClick={onSwap}>
              Übung tauschen
            </Button>
          )}
        </div>
      )}
      <Button full className="mt-2" variant="ghost" onClick={onClose}>
        Hier bleiben
      </Button>
    </Sheet>
  );
}

"use client";

import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/sheet";
import type { EingabeHinweis } from "@/lib/eingabeschutz";

/** Außerhalb der animierten Satzkarte und über der Pausenleiste. */
export function EingabeFrage({
  hinweis, onClose, onConfirm,
}: {
  hinweis: EingabeHinweis;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return createPortal(
    <Sheet open title="Eingabe prüfen" onClose={onClose}>
      <p className="mb-4 text-base font-semibold leading-snug text-fg">{hinweis.text}</p>
      <Button full type="button" className="min-h-[52px] touch-manipulation" onClick={onClose}>Korrigieren</Button>
      {!hinweis.ungueltig && (
        <Button full type="button" variant="secondary" className="mt-2 min-h-12 touch-manipulation" onClick={onConfirm}>
          Trotzdem übernehmen
        </Button>
      )}
    </Sheet>,
    document.body,
  );
}

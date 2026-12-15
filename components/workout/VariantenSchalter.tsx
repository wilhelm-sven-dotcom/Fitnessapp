import { ChevronDown, ChevronUp } from "lucide-react";
import { Pressable } from "@/components/ui/pressable";

export function VariantenSchalter({
  anzahl,
  offen,
  umschalten,
}: {
  anzahl: number;
  offen: boolean;
  umschalten: () => void;
}) {
  if (!anzahl) return null;
  const Pfeil = offen ? ChevronUp : ChevronDown;
  return (
    <Pressable
      type="button"
      aria-expanded={offen}
      className="mb-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-inner bg-surface-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:ring-fokus"
      onClick={umschalten}
    >
      <span className="min-w-0">
        <span className="block text-sm font-bold text-accent-ink">
          {anzahl} {anzahl === 1 ? "Variante" : "Varianten"} {offen ? "ausblenden" : "anzeigen"}
        </span>
        <span className="block text-xs text-muted">Im Plan steht jede Bewegung nur einmal.</span>
      </span>
      <Pfeil size={18} aria-hidden className="shrink-0 text-accent-ink" />
    </Pressable>
  );
}

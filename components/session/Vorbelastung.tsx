import { ChevronDown } from "lucide-react";
import { AtlasMark } from "@/components/trainer/AtlasMark";
import { Button } from "@/components/ui/Button";
import type { Vorermuedung } from "@/lib/atlas/vorermuedung";
import { fmtGewicht } from "@/lib/format";

export function Vorbelastung({
  hinweis, wdh, leichter, proHantel,
}: {
  hinweis: Vorermuedung;
  wdh?: number;
  leichter?: { kg: number; uebernehmen: () => void };
  proHantel: boolean;
}) {
  return (
    <div data-testid="atlas-vorermuedung" className="mt-2 rounded-kachel border-dick border-rand bg-sonne px-3 py-2 text-sm leading-tight text-sonne-auf">
      <details className="group">
        <summary className="min-h-11 cursor-pointer list-none rounded-inner focus-visible:ring-2 focus-visible:ring-fokus [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-1 font-display font-extrabold">
            <AtlasMark size={14} /> ATLAS · {hinweis.name} vorbelastet
            <ChevronDown size={17} aria-hidden className="ml-auto shrink-0 group-open:rotate-180" />
          </span>
          <span className="mt-1 block font-semibold">{hinweis.text}</span>
        </summary>
        <p className="my-2 leading-snug">{hinweis.grund}</p>
        {leichter && <p className="mb-2 leading-snug">
          Du kannst alle Arbeitssätze hier eine Gewichtsstufe leichter beginnen. Das Aufwärmen bleibt gleich.
        </p>}
      </details>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span>{wdh ? `Starte mit ${wdh} Wdh. und etwas Reserve.` : "Lass etwas Reserve."}</span>
        {leichter && (
          <Button variant="secondary" className="min-h-11 shrink-0 flex-col gap-0 px-3 tabular-nums"
            onClick={leichter.uebernehmen}>
            Auf {fmtGewicht(leichter.kg)} kg
            {proHantel && <span className="text-xs">je Hantel</span>}
          </Button>
        )}
      </div>
    </div>
  );
}

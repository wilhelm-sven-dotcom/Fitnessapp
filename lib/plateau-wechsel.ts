import type { Plateau } from "@/lib/plateau";
import { passtZurSchonung, reqOk } from "@/lib/progression";
import { swapItem, todayKey, type DailySession } from "@/lib/session-model";
import { swapPoolFor } from "@/lib/swap-pool";
import type { Exercise, InjuryArea } from "@/lib/types";
import { bewegungKey } from "@/lib/varianten";
import { muscleOf } from "@/lib/volume";

/** Nur für die noch nicht gestartete Tagesplanung. Die sichtbare Fassung
 * enthält schon die Tagesform. Deshalb immer den ursprünglichen Plan ändern,
 * damit Extras nicht zweimal aufgeschlagen werden und ausgeblendete Übungen
 * erhalten bleiben. Die Historie und ihre Lasten werden nicht übertragen. */
export function plateauWechsel(
  basis: DailySession,
  plan: DailySession,
  plateaus: readonly Plateau[],
  katalog: Exercise[],
  has: (k: string) => boolean,
  heuteDeaktiviert: readonly string[],
  injuries: InjuryArea[] = ["rücken"],
  ref = new Date(),
) {
  if (basis.id !== plan.id || basis.date !== todayKey(ref) || plan.date !== basis.date ||
    [basis, plan].some(s => s.completedAt || (s.variant && s.variant !== "normal"))) return;

  for (const plateau of plateaus) {
    if (!plateau.wechselSinnvoll || heuteDeaktiviert.includes(plateau.exId)) continue;
    const slot = plan.items.find(it => it.exerciseId === plateau.exId);
    if (!slot || !basis.items.some(it => it.id === slot.id && it.exerciseId === slot.exerciseId)) continue;
    const alt = katalog.find(e => e.id === slot.exerciseId);
    if (!alt || !reqOk(alt, has) || !passtZurSchonung(alt, { injuries })) continue;
    // Der gemeinsame Tauschpool priorisiert Varianten derselben Bewegung.
    // Eine Variante darf am selben Platz stehen, aber nie doppelt im Plan.
    const alternative = swapPoolFor(basis, slot.id, katalog, has, heuteDeaktiviert).find(e =>
      e.weighted && e.unit === "Wdh" && e.pattern === alt.pattern && muscleOf(e).primary === plateau.muskel &&
      e.repLow <= slot.repHigh && e.repHigh >= slot.repLow && passtZurSchonung(e, { injuries }) &&
      !plateaus.some(p => p.exId === e.id) &&
      !plan.items.some(it => it.id !== slot.id && bewegungKey(it.exerciseId) === bewegungKey(e.id)));
    if (!alternative) continue;
    const neu = swapItem(basis, slot.id, alternative);
    if (neu !== basis) return { plateau, alternative, neu };
  }
}

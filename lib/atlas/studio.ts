import { LIB } from "@/lib/exercises";
import { NUR_LIFE_FITNESS, passtZurSchonung, reqOk } from "@/lib/progression";
import type { InjuryArea } from "@/lib/types";

/** Wie die Tagesplanung, hier einschließlich der verfügbaren Ausdauergeräte.
 *  Bei fehlender Studioausstattung gibt es keine freigegebenen Empfehlungen. */
export function studioUebungen(
  has: (k: string) => boolean,
  disabled: readonly string[],
  schonung: { backSafe?: boolean; injuries: InjuryArea[] },
) {
  if (!has(NUR_LIFE_FITNESS)) return [];
  return LIB.filter((e) => !disabled.includes(e.id) && reqOk(e, has) && passtZurSchonung(e, schonung));
}

import { bewegungKey } from "@/lib/varianten";
import { reqOk } from "@/lib/progression";
import type { DailySession } from "@/lib/session-model";
import type { Exercise } from "@/lib/types";

/**
 * Geteilte Pool-POLITIK für Übungs-Tausch/-Ergänzung — genutzt vom
 * SessionEditSheet (Planung + „Einheit umbauen") und vom Schnell-Tausch in der
 * Trainings-Bühne. 1:1 aus dem Edit-Sheet extrahiert, Verhalten unverändert.
 */

/** Tausch-Katalog: nach Kraft und Cardio getrennt, ohne fehlendes Equipment, ohne vom
 *  Nutzer deaktivierte Übungen (GEPLANTE Items bleiben — nur neue Vorschläge
 *  respektieren die Liste). */
export function swapCatalog(
  allLib: Exercise[],
  has: (k: string) => boolean,
  disabled: readonly string[],
  cardio = false,
): Exercise[] {
  const blocked = new Set(disabled);
  return allLib.filter(
    (e) => (e.pattern === "cardio") === cardio && reqOk(e, has) && !blocked.has(e.id),
  );
}

/** Tausch-Pool für EIN Item: gleiches Muster zuerst (naheliegende
 *  Alternativen), danach der ganze Rest — freie Wahl statt Muster-Korsett.
 *  Bereits verplante Übungen fallen raus, die aktuelle bleibt (Haken). */
export function swapPoolFor(
  session: DailySession,
  itemId: string,
  allLib: Exercise[],
  has: (k: string) => boolean,
  disabled: readonly string[],
): Exercise[] {
  const used = new Set(session.items.filter((it) => it.id !== itemId).map((it) => bewegungKey(it.exerciseId)));
  const curId = session.items.find((it) => it.id === itemId)?.exerciseId;
  const cur = allLib.find((e) => e.id === curId);
  const available = swapCatalog(allLib, has, disabled, cur?.pattern === "cardio");
  const rest = available.filter((e) => !used.has(bewegungKey(e.id)));
  if (!cur) return rest;
  const rang = (e: Exercise) =>
    e.id === cur.id ? 0 : bewegungKey(e.id) === bewegungKey(cur.id) ? 1 : e.pattern === cur.pattern ? 2 : 3;
  return rest.sort((a, b) => rang(a) - rang(b));
}

/** Ergänzungs-Pool: Zeitblöcke sind manuell ergänzbar. Die automatische
 * Planung und der schnelle Übungstausch bleiben auf Krafttraining begrenzt. */
export function addPoolFor(
  session: DailySession,
  allLib: Exercise[],
  has: (k: string) => boolean,
  disabled: readonly string[],
): Exercise[] {
  const usedIds = new Set(session.items.map((it) => bewegungKey(it.exerciseId)));
  return allLib.filter((e) => !usedIds.has(bewegungKey(e.id)) && !disabled.includes(e.id) && reqOk(e, has));
}

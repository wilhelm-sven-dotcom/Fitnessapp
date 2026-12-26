import { bewegungKey } from "@/lib/varianten";
import { modelleFuer } from "@/lib/life-fitness";
import { geschonteMuskeln } from "@/lib/tagesplan";
import { passtZurSchonung, reqOk } from "@/lib/progression";
import { addItem, swapItem, type DailySession } from "@/lib/session-model";
import type { EquipKey, Exercise, InjuryArea, ModellKey, Muscle } from "@/lib/types";

/**
 * Geteilte Pool-POLITIK für Übungs-Tausch/-Ergänzung — genutzt vom
 * SessionEditSheet (Planung und laufende Einheit) und vom Schnell-Tausch.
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

/** „Alle“ lässt beim Tausch nach Bestätigung eine Muskel-Ausnahme zu.
 * Profilverletzungen, Rückenschutz und bereits verplante Bewegungen bleiben gesperrt. */
export function manuelleWahl(
  session: DailySession,
  itemId: string | null,
  allLib: Exercise[],
  has: (k: string) => boolean,
  disabled: readonly string[],
  ort: { id: string; equip: readonly EquipKey[] } | null,
  schutz: { geschont: readonly Muscle[]; backSafe?: boolean; injuries?: InjuryArea[] },
) {
  const alt = session.items.find(it => it.id === itemId);
  const benutzt = new Set(session.items.filter(it => it !== alt).map(it => bewegungKey(it.exerciseId)));
  const katalog = allLib.map(ex => {
    const betroffen = geschonteMuskeln(ex, schutz.geschont);
    const gesperrt = benutzt.has(bewegungKey(ex.id)) ? "Schon im Plan"
      : !passtZurSchonung(ex, { backSafe: schutz.backSafe }) ? "Rückenschutz aktiv"
      : !passtZurSchonung(ex, { injuries: schutz.injuries }) ? "Verletzung im Profil"
      : session.variant === "exam" && ex.pattern === "cardio" ? "Im Krafttest gesperrt"
      : !alt && betroffen.length ? "Muskel wird heute geschont"
      : undefined;
    const trotzSchonung = !gesperrt && betroffen.length ? betroffen : undefined;
    return { ex, gesperrt, trotzSchonung };
  });
  const frei = new Map(katalog.filter(k => !k.gesperrt).map(k => [k.ex.id, k]));
  const pool = (itemId
    ? swapPoolFor(session, itemId, allLib, has, disabled)
    : addPoolFor(session, allLib, has, disabled)
  ).filter(e => frei.has(e.id) && !frei.get(e.id)?.trotzSchonung);

  function waehlen(id: string, modell?: ModellKey, bestaetigt = false): DailySession {
    const wahl = frei.get(id);
    if (!wahl || (itemId && !alt) || (wahl.trotzSchonung && !bestaetigt)) return session;
    const { ex, trotzSchonung } = wahl;
    if (modell && !modelleFuer(ex, [modell]).length) return session;
    if (alt?.exerciseId === id && alt.modell === modell) return session;
    const plan = itemId ? swapItem(session, itemId, ex) : addItem(session, ex);
    if (plan === session) return session;
    const slot = itemId ?? plan.items[plan.items.length - 1].id;
    const fremd = !pool.includes(ex) || (modell && !ort?.equip.includes(modell));
    const ausnahme = fremd && ort ? { id, ortId: ort.id } : undefined;
    return {
      ...plan,
      items: plan.items.map(it => it.id !== slot ? it : {
        ...it,
        ...(modell && { modell }),
        ...(ausnahme && { einmalig: ausnahme }),
        ...(trotzSchonung && { trotzSchonung: { id, muskeln: trotzSchonung }, why: "Von dir trotz Muskelschonung gewählt." }),
        ...(alt && allLib.some(e => e.id === alt.exerciseId && e.pattern === "cardio") && { sets: ex.sets }),
      }),
    };
  }
  return { pool, katalog, waehlen };
}

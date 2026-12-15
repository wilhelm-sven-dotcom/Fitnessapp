"use client";

import { useEffect, useState } from "react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { Button } from "@/components/ui/Button";
import { Kicker } from "@/components/ui/Kicker";
import { STUDIO_LF1 } from "@/lib/life-fitness";
import { fmtGewicht } from "@/lib/format";
import { LF_GEWICHTSSTUFE, ORT_STUDIO_ID } from "@/lib/orte";
import { toast } from "@/lib/toast";

/** Der persönliche Name kommt nur aus dem Link-Fragment. Erst der bewusste
 * Tipp speichert die Vorlage. Andere Orte und der komplette Verlauf bleiben. */
export function StudioEinrichtung() {
  const { gyms, studioEinrichten } = useTraining();
  const [name, setName] = useState("");
  useEffect(() => {
    const lesen = () => {
      const hash = window.location.hash;
      if (!hash.startsWith("#lf1=")) return setName("");
      const label = new URLSearchParams(hash.slice(1)).get("lf1")?.trim();
      setName(
        label && label.length <= 40 && /^[\p{L}\p{M}\p{N} .&’'()-]+$/u.test(label) ? label : "",
      );
    };
    lesen();
    window.addEventListener("hashchange", lesen);
    return () => window.removeEventListener("hashchange", lesen);
  }, []);
  if (!name) return null;
  const alt = gyms.find((g) => g.id === ORT_STUDIO_ID);
  const vergeben = gyms.some(
    (g) => g.id !== ORT_STUDIO_ID && g.name.toLowerCase() === name.toLowerCase(),
  );
  const schliessen = () => {
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    setName("");
  };
  return (
    <section className="mb-4 space-y-3 rounded-card border-dick border-rand bg-surface-1 p-4">
      <Kicker>Deine Studiovorlage</Kicker>
      <h2 className="break-words font-display text-xl font-extrabold text-fg">{name}</h2>
      <p className="text-sm leading-relaxed text-muted">
        {vergeben ? (
          "Dieser Ort existiert bereits. Wähle ihn unten aus und aktiviere dort „Nur Life Fitness“."
        ) : (
          <>
            {" "}
            {alt ? `Ersetzt die Ausstattung von „${alt.name}“` : "Erstellt dein Studio"} mit den{" "}
            {STUDIO_LF1.length} ausgewählten Life-Fitness-Geräten, Kurz- und Langhanteln und einer Bank.
            Andere Trainingsorte werden deaktiviert.
            Die Maschinen werden auf {fmtGewicht(LF_GEWICHTSSTUFE)} kg pro Stufe eingestellt.
            Deine bisherigen Sätze und die anderen Orte bleiben gespeichert.
          </>
        )}
      </p>
      {!vergeben && (
        <Button
          full
          onClick={() => {
            studioEinrichten(name);
            schliessen();
            toast("Studio übernommen. Deine Satzübersicht findest du unter Orte & Geräte.", {
              kind: "success",
            });
          }}
        >
          Studio übernehmen
        </Button>
      )}
      <Button full variant="secondary" onClick={schliessen}>
        {vergeben ? "Schließen" : "Abbrechen"}
      </Button>
    </section>
  );
}

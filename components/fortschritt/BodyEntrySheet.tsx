"use client";

import { Camera, Images, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Pressable } from "@/components/ui/pressable";
import { Segment } from "@/components/ui/Segment";
import { Sheet } from "@/components/ui/sheet";
import { useTraining } from "@/components/providers/TrainingProvider";
import { ANSICHTEN, type FotoAnsicht } from "@/lib/fotovergleich";
import { deletePhoto, downscaleImage, genPhotoId, putPhoto, uploadPhoto } from "@/lib/photo-store";
import { toast } from "@/lib/toast";
import { todayKey } from "@/lib/session-model";

export function BodyEntrySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addBodyMetric } = useTraining();
  const [bw, setBw] = useState("");
  const [waist, setWaist] = useState("");
  const photoRef = useRef<HTMLInputElement>(null);
  const galerie = useRef<HTMLInputElement>(null);
  const [ansicht, setAnsicht] = useState<FotoAnsicht>();
  const [datum, setDatum] = useState("");
  const [foto, setFoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [speichert, setSpeichert] = useState(false);
  const [meldung, setMeldung] = useState("");
  const nummer = useRef(0);
  useEffect(
    () => () => {
      if (foto) URL.revokeObjectURL(foto.url);
    },
    [foto],
  );
  useEffect(
    () => () => {
      nummer.current++;
    },
    [],
  );

  function schliesse() {
    if (speichert) return;
    nummer.current++;
    setFoto(null);
    setAnsicht(undefined);
    setDatum("");
    setPhotoBusy(false);
    setMeldung("");
    onClose();
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || speichert) return;
    const n = ++nummer.current;
    setPhotoBusy(true);
    setMeldung("");
    let url = "";
    try {
      const blob = await downscaleImage(file);
      const vorschau = new Image();
      url = URL.createObjectURL(blob);
      vorschau.src = url;
      await vorschau.decode();
      if (n === nummer.current) {
        setFoto({ blob, url });
        url = "";
      }
    } catch {
      if (n === nummer.current) setMeldung("Foto nicht lesbar. Wähle bitte ein anderes Bild.");
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (n === nummer.current) setPhotoBusy(false);
    }
  }
  const ungueltig = [bw, waist].some(
    (w) => w.trim() && (!Number.isFinite(Number(w)) || Number(w) <= 0),
  );
  const datumFalsch = !!datum && (datum > todayKey() || datum < "1900-01-01");
  const erlaubt =
    !ungueltig && !datumFalsch && !speichert && !photoBusy && !!(foto || bw.trim() || waist.trim());

  async function addBody() {
    if (!erlaubt) return;
    setSpeichert(true);
    setMeldung("");
    let photoId: string | undefined;
    try {
      // Der Entwurf bleibt flüchtig. Auch der private Cloud-Spiegel startet
      // erst nach der Bestätigung und erfolgreichem lokalem Speichern.
      if (foto) {
        if (typeof indexedDB === "undefined") throw new Error("Kein Fotospeicher");
        photoId = genPhotoId();
        await putPhoto(photoId, foto.blob);
      }
      const zeit = new Date();
      if (foto && datum && datum !== todayKey(zeit)) {
        const [jahr, monat, tag] = datum.split("-").map(Number);
        zeit.setFullYear(jahr, monat - 1, tag);
      }
      await addBodyMetric({
        date: zeit.toISOString(),
        weightKg: bw.trim() ? Number(bw) : undefined,
        waistCm: waist.trim() ? Number(waist) : undefined,
        ...(photoId ? { photoId, photoView: ansicht } : {}),
      });
    } catch {
      if (photoId) void deletePhoto(photoId).catch(() => {});
      setMeldung(
        "Speichern fehlgeschlagen. Prüfe den freien Gerätespeicher und versuche es erneut.",
      );
      setSpeichert(false);
      return;
    }
    if (photoId && foto) void uploadPhoto(photoId, foto.blob).catch(() => {});
    setBw("");
    setWaist("");
    setSpeichert(false);
    toast("Eintrag gespeichert.", { kind: "success" });
    schliesse();
  }

  const eingabe =
    "min-h-11 min-w-0 flex-1 rounded-card bg-surface-2 px-3 py-2.5 text-center font-mono tabular-nums text-fg placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-fokus";
  return (
    <Sheet open={open} onClose={schliesse} title="Körperdaten eintragen">
      <div className="flex gap-2">
        <input
          type="number"
          inputMode="decimal"
          step="0.1"
          value={bw}
          disabled={speichert}
          onChange={(e) => setBw(e.target.value)}
          placeholder="Gewicht kg"
          aria-label="Körpergewicht in kg"
          className={eingabe}
        />
        <input
          type="number"
          inputMode="decimal"
          step="0.1"
          value={waist}
          disabled={speichert}
          onChange={(e) => setWaist(e.target.value)}
          placeholder="Bauch cm"
          aria-label="Bauchumfang in cm"
          className={eingabe}
        />
      </div>
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onPhoto}
        className="hidden"
      />
      <input ref={galerie} type="file" accept="image/*" onChange={onPhoto} className="hidden" />
      {foto ? (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-3 rounded-card bg-surface-2 p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={foto.url} alt="Vorschau" className="h-16 w-16 rounded-inner object-contain" />
            <span className="flex-1 text-sm font-medium">Foto angehängt</span>
            <Pressable
              disabled={speichert}
              onClick={() => {
                setFoto(null);
                setAnsicht(undefined);
                setDatum("");
                setMeldung("");
              }}
              aria-label="Foto entfernen"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-pill text-muted"
            >
              <X size={16} />
            </Pressable>
          </div>
          <label className="block text-sm font-medium">
            Datum von Foto und Messwerten
            <input
              type="date"
              min="1900-01-01"
              max={todayKey()}
              value={datum || todayKey()}
              onChange={(e) => setDatum(e.target.value)}
              disabled={speichert}
              className="mt-1 block min-h-11 w-full min-w-0 rounded-inner bg-surface-2 px-2 text-base text-fg"
            />
          </label>
          <p className="text-sm text-muted">
            Mit welcher Ansicht soll die App dieses Foto künftig vergleichen?
          </p>
          <Segment
            label="Fotoansicht"
            options={ANSICHTEN}
            value={ansicht}
            onChange={setAnsicht}
            disabled={speichert}
            className="[&_button]:px-0.5 [&_button]:text-xs"
          />
          <p className="text-xs leading-relaxed text-muted">
            Gleiches Licht, gleicher Abstand und dieselbe Haltung erleichtern den Vergleich. Bei
            Anmeldung synchronisiert die App das Foto nach dem Eintragen mit deiner privaten Cloud.
          </p>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="grow px-2 text-sm"
            disabled={photoBusy || speichert}
            onClick={() => photoRef.current?.click()}
          >
            <Camera size={16} />
            {photoBusy ? "Lädt …" : "Fortschritts-Foto"}
          </Button>
          <Button
            variant="secondary"
            className="grow px-2 text-sm"
            disabled={photoBusy || speichert}
            onClick={() => galerie.current?.click()}
          >
            <Images size={16} />
            Galerie
          </Button>
        </div>
      )}
      {(meldung || ungueltig || datumFalsch) && (
        <p role="alert" className="mt-2 text-sm text-warnung">
          {meldung ||
            (datumFalsch
              ? "Bitte prüfe das Datum der Aufnahme."
              : "Bitte gib einen positiven Wert ein.")}
        </p>
      )}
      <Button full variant="strong" className="mt-3" disabled={!erlaubt} onClick={addBody}>
        <Plus size={16} />
        {speichert ? "Speichert …" : "Eintragen"}
      </Button>
    </Sheet>
  );
}

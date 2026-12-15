"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useSpotifyToken } from "@/components/spotify/useSpotify";
import { playerState, setVolume } from "@/lib/spotify";
import { spotifyCountdown } from "@/lib/spotify-countdown";

/** Nur mit ausdrücklicher Auswahl und aktiver Verbindung. Im Hintergrund
 *  frieren mobile Browser Timer ein, daher sofort die Rückkehr anfordern. */
export function useSpotifyDuck(enabled: boolean): { duckFor: (ms: number) => void } {
  const { connected, validToken } = useSpotifyToken();
  const musik = useMemo(
    () =>
      spotifyCountdown({
        token: validToken,
        state: playerState,
        volume: setVolume,
      }),
    [validToken],
  );
  const aktiv = enabled && connected;

  const duckFor = useCallback(
    (ms: number) => {
      if (ms <= 0) void musik.restore();
      else if (aktiv && !document.hidden) void musik.duckFor(ms);
    },
    [aktiv, musik],
  );

  useEffect(() => {
    if (!aktiv) return;
    const restore = () => {
      void musik.restore();
    };
    const onVisibility = () => {
      if (document.hidden) restore();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", restore);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", restore);
      restore();
    };
  }, [aktiv, musik]);

  return { duckFor };
}

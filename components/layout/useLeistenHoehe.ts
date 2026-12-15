"use client";

import { useCallback, useRef } from "react";

/** Navigation und Satzleiste brauchen auch nach einem Wechsel des Inhalts
 * genug Platz zum Scrollen. Der Observer liefert die Höhe inklusive Rahmen
 * und iPhone-Sicherheitsabstand nach dem Layout. Die CSS-Variable erspart
 * eine synchrone Messung beim Einhängen und einen erneuten React-Durchlauf. */
export function useLeistenHoehe(name: "--nav-h" | "--satz-h") {
  const aufraeumen = useRef<(() => void) | null>(null);
  return useCallback((el: HTMLElement | null) => {
    aufraeumen.current?.();
    aufraeumen.current = null;
    if (!el) return;
    // Auch der Toaster außerhalb der AppShell braucht die Navigationshöhe.
    const ziel = name === "--nav-h" ? document.documentElement : el.parentElement;
    if (!ziel) return;
    const ro = new ResizeObserver(([eintrag]) => {
      const hoehe = eintrag.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight;
      ziel.style.setProperty(name, Math.ceil(hoehe) + "px");
    });
    ro.observe(el, { box: "border-box" });
    aufraeumen.current = () => {
      ro.disconnect();
      ziel.style.removeProperty(name);
    };
  }, [name]);
}

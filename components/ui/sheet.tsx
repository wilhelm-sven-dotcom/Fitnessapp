"use client";

import { AnimatePresence, motion, useDragControls, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";
import { FILM, TRANSPORT_AUS, TRANSPORT_EIN } from "@/lib/motion";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

// Bei mehreren offenen Blättern reagiert nur das oberste auf Tab/Escape.
const stapel: string[] = [];
let vorherOverflow = "";

/**
 * Bottom sheet used by every modal in the app. Accessibility contract:
 * focus moves INTO the panel on open, Tab cycles inside it (trap), Escape
 * closes, and focus returns to the trigger on close — otherwise keyboard/
 * VoiceOver users keep operating the page behind the backdrop.
 * Motion = Filmtransport (Handoff motion/): Scrim steht SOFORT auf 40 %
 * Tinte und fällt hart; das Sheet transportiert in 213 ms von unten mit
 * leichtem Überschuss und rastet nach 47 ms ein (Keyframe 82 % + Sprung),
 * Abgang 180 ms Transport-aus. Reduced motion: harte Schnitte (0 ms).
 */
export function Sheet({
  open,
  onClose,
  title,
  footer,
  scrollKey,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  footer?: React.ReactNode;
  /** Beim Blättern den Inhalt nach oben setzen, Fokus auf der Navigation lassen. */
  scrollKey?: string;
  children: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const dragControls = useDragControls();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  // `onClose` kommt bei den meisten Aufrufern als Inline-Funktion und ist
  // damit bei jedem Render neu. Hinge der Effekt daran, liefe er bei jedem
  // Render der Elternseite neu (Fokus zurück zum Auslöser, dann wieder aufs
  // Blatt) — ein Feld im Blatt verlor so den Fokus und die Tastatur.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (open && scrollKey && contentRef.current) contentRef.current.scrollTop = 0;
  }, [open, scrollKey]);

  useEffect(() => {
    if (!open) return;
    if (!stapel.length) vorherOverflow = document.body.style.overflow;
    stapel.push(titleId);
    const oben = () => stapel[stapel.length - 1] === titleId;
    restoreRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Focus after the mount frame so the enter animation doesn't fight it.
    const t = window.setTimeout(() => {
      const panel = panelRef.current;
      if (oben() && panel && !panel.contains(document.activeElement))
        panel.focus({ preventScroll: true });
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (!oben() || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.preventDefault();
        onCloseRef.current();
      }
      if (e.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null,
      );
      if (!items.length) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      const zurueck = oben();
      stapel.splice(stapel.indexOf(titleId), 1);
      if (!stapel.length) document.body.style.overflow = vorherOverflow;
      window.clearTimeout(t);
      if (zurueck) restoreRef.current?.focus({ preventScroll: true });
    };
  }, [open, titleId]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50" data-sheet={title ?? ""}>
          {/* Scrim aus dem Token, erscheint und fällt HART. */}
          <motion.div
            className="absolute inset-0"
            style={{ backgroundColor: "var(--scrim)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0 } }}
            exit={{ opacity: 0, transition: { duration: 0 } }}
            onClick={onClose}
          />
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[96dvh] max-w-md flex-col rounded-t-card border-dick border-b-0 border-rand bg-surface-1 focus:outline-none"
            initial={reduce ? { opacity: 0 } : { y: "103%" }}
            animate={
              reduce
                ? { opacity: 1, transition: { duration: 0 } }
                : {
                    // Überschuss in % statt px (Framer mischt keine Einheiten):
                    // −1,2 % ≈ 4–7 px je Sheet-Höhe, Raste = gehaltener Frame + Sprung.
                    y: ["103%", "-1.2%", "-1.2%", "0%"],
                    transition: {
                      duration: FILM.sheetAuf,
                      times: [0, 0.82, 0.999, 1],
                      ease: [TRANSPORT_EIN, "linear", "linear"],
                    },
                  }
            }
            exit={
              reduce
                ? { opacity: 0, transition: { duration: 0 } }
                : { y: "103%", transition: { duration: FILM.sheetZu, ease: TRANSPORT_AUS } }
            }
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 1 }}
            onDragEnd={(_, info) => {
              // Swipe the sheet down past a threshold (or with a downward flick)
              // to dismiss; otherwise it springs back to its resting position
              // (the drag constraint at y:0) — no half-open state.
              if (info.offset.y > 110 || info.velocity.y > 500) onClose();
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
          >
            {/* Grab zone = handle pill + title. Pointer-down here starts the
                drag (dragListener is off), so swiping the scrollable content /
                video below scrolls normally and never drags the sheet. Swipe
                this zone down to dismiss. */}
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="shrink-0 cursor-grab select-none active:cursor-grabbing"
              style={{ touchAction: "none" }}
            >
              <div className="flex justify-center pb-1 pt-3">
                <span className="h-1.5 w-10 rounded-pill bg-rand" />
              </div>
              {title && (
                <div className="flex items-center gap-2 pl-5 pr-2">
                  <h3
                    id={titleId}
                    aria-live={scrollKey ? "polite" : undefined}
                    className="min-w-0 flex-1 break-words font-display text-xl font-extrabold leading-tight"
                  >
                    {title}
                  </h3>
                  <button
                    type="button"
                    aria-label={`${title} schließen`}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={onClose}
                    className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-fokus"
                  >
                    <X size={22} aria-hidden />
                  </button>
                </div>
              )}
            </div>
            <div
              ref={contentRef}
              // overscroll-contain: am Listenende kein Durchscrollen auf die
              // Seite dahinter — das Sheet bleibt eine eigene Scroll-Welt.
              className="min-h-0 overflow-y-auto overscroll-contain px-5 pt-2"
              style={{
                maxHeight: footer ? undefined : "78dvh",
                paddingBottom: footer ? "1rem" : "calc(env(safe-area-inset-bottom) + 2rem)",
              }}
            >
              {children}
            </div>
            {footer && (
              <div
                className="shrink-0 border-t-2 border-line-card px-4 pt-3"
                style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
              >
                {footer}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

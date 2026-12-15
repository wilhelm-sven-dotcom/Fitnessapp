import { Lightbulb, ShieldAlert } from "lucide-react";
import { useTraining } from "@/components/providers/TrainingProvider";
import { hinweisHeute, technikTipp } from "@/lib/technik";
import { stressesInjury } from "@/lib/progression";
import type { Exercise } from "@/lib/types";

export function Ausfuehrung({ ex, why, notiz }: { ex: Exercise; why?: string; notiz?: string }) {
  const { lastPerf, backSafeActive } = useTraining();
  const tipp = technikTipp(ex);
  const warnen = backSafeActive && stressesInjury(ex, "rücken");
  const heute = hinweisHeute(ex, lastPerf(ex.id), backSafeActive);
  return (
    <div className="mb-4 space-y-3">
      {warnen && (
        <p role="status" className="flex items-start gap-2 text-sm font-bold text-warnung">
          <ShieldAlert className="shrink-0" size={18} aria-hidden /> {heute}
        </p>
      )}
      {notiz && (
        <p className="break-words text-sm text-fg">
          <b>Deine Notiz</b> · {notiz}
        </p>
      )}
      {ex.steps?.length > 0 ? (
        <div>
          <h4 className="mb-2 font-display text-lg font-extrabold text-fg">Ausführung</h4>
          <ol className="space-y-2">
            {ex.steps.map((s, i) => (
              <li key={i} className="flex gap-2.5 text-base leading-snug text-fg">
                <span
                  aria-hidden
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-strong text-xs font-bold tabular-nums text-on-strong"
                >
                  {i + 1}
                </span>
                <span className="min-w-0 break-words">{s}</span>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        !tipp && (
          <p className="text-sm text-muted">Für diese Übung ist noch keine Anleitung hinterlegt.</p>
        )
      )}
      {tipp && (
        <div className="rounded-inner bg-surface-2 px-3 py-2.5">
          <h4 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-accent-ink">
            <Lightbulb size={17} aria-hidden /> Darauf achten
          </h4>
          <p className="break-words text-sm leading-snug text-fg">{tipp}</p>
        </div>
      )}
      {heute && !warnen && <p className="text-sm text-fg">{heute}</p>}
      {ex.back && ex.back !== tipp && (
        <p className="text-sm text-muted">
          <b className="text-fg">Rücken</b> · {ex.back}
        </p>
      )}
      {ex.easier && (
        <p className="text-sm text-muted">
          <b className="text-fg">Leichter</b> · {ex.easier}
        </p>
      )}
      {why && (
        <p className="text-sm text-muted">
          <b className="text-fg">Warum heute?</b> {why}
        </p>
      )}
    </div>
  );
}

/** Gemeinsame Tonhöhen, Hüllkurve und Pegel für das Training und die Hörprobe. */
export type Ton = readonly [hz: number, dauerMs: number, versatzMs: number];
export interface Signal {
  toene: Ton[];
  pegel: number;
}

export const ANSTIEG_MS = 8;
export const ABFALL_MS = 35;
export const spitze = (signal: Signal, stufe: number) =>
  Math.min(0.82, signal.pegel * stufe);

export function doppelton(rest: number): Signal {
  const hz = rest >= 3 ? 1175 : rest === 2 ? 1397 : 1568;
  return {
    pegel: 0.24,
    toene: [
      [hz, 105, 0],
      [hz, 130, 165],
    ],
  };
}

export const schluss: Signal = {
  pegel: 0.29,
  toene: [
    [1760, 155, 0],
    [1397, 155, 200],
    [1046, 305, 400],
  ],
};

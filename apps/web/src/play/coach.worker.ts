import { hint, judge, type Game, type Judged, type PlainMove } from '@chess/engine';

export type Lesson = { kind: 'hint' | 'review'; game: Game };
export type Told = { hint: PlainMove | null } | { judged: Judged } | { done: true };

const port = self as unknown as { onmessage: (e: MessageEvent<Lesson>) => void; postMessage(m: Told): void };
port.onmessage = ({ data: { kind, game } }) => {
  if (kind === 'hint') return port.postMessage({ hint: hint(game) });
  for (const judged of judge(game)) port.postMessage({ judged });
  port.postMessage({ done: true });
};

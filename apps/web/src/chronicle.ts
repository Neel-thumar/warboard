import type { MoveEvent, PieceState, Result } from '@chess/core';
import { colorName, pieceName } from './names';

const VERBS = ['fells', 'strikes down', 'topples', 'overcomes'];
const side = (c: 'w' | 'b') => colorName[c].toLowerCase();

/** One factual line for a notable move, or null for a quiet one. */
export function chronicleLine(e: MoveEvent): string | null {
  const n = Math.ceil(e.ply / 2);
  const prefix = `${n}${e.color === 'w' ? '.' : '…'} `;
  const mover = `The ${side(e.color)} ${pieceName[e.piece]}`;
  const enemy = side(e.color === 'w' ? 'b' : 'w');
  let text: string | null = null;
  if (e.capture) text = `${mover} ${VERBS[e.ply % VERBS.length]} the ${enemy} ${pieceName[e.capture.type]} on ${e.to}`;
  else if (e.castle) text = `The ${side(e.color)} king shelters behind the walls`;
  else if (e.promotion) text = `${mover} reaches ${e.to}`;
  if (e.promotion) text += ` and becomes a ${pieceName[e.promotion]}`;
  if (e.end?.kind === 'checkmate') text = `${text ?? `${mover} moves to ${e.to}`}. Checkmate`;
  else if (e.check) text = `${text ?? `${mover} moves to ${e.to}`}, giving check`;
  return text && prefix + text + '.';
}

export function resultText(result: Result, names: Record<'w' | 'b', string>): { title: string; detail: string } {
  const how: Record<Result['reason'], string> = {
    checkmate: 'by checkmate',
    stalemate: 'by stalemate',
    repetition: 'by threefold repetition',
    'fifty-move': 'by the fifty-move rule',
    material: 'by insufficient material',
    agreement: 'by agreement',
    resign: 'by resignation',
    timeout: 'on time',
  };
  return {
    title: result.winner ? `${names[result.winner]} wins` : 'Draw',
    detail: how[result.reason],
  };
}

/** Facts about the finished game for the result card. */
export function recap(events: MoveEvent[], pieces: PieceState[][]): string[] {
  const captures = events.filter((e) => e.capture);
  const checks = events.filter((e) => e.check).length;
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const totals = [count(Math.ceil(events.length / 2), 'move')];
  if (captures.length) totals.push(count(captures.length, 'capture'));
  if (checks) totals.push(count(checks, 'check'));
  const lines = [totals.join(', ')];
  const final = events.at(-1);
  if (final?.end?.kind === 'checkmate') lines.push(`Finishing blow: ${pieceName[final.promotion ?? final.piece]} to ${final.to}`);
  if (captures[0]) lines.push(`First blood: ${colorName[captures[0].color]}, move ${Math.ceil(captures[0].ply / 2)}`);
  let quiet = 0;
  let longest = 0;
  for (const e of events) longest = Math.max(longest, (quiet = e.capture || e.check ? 0 : quiet + 1));
  if (longest > 5) lines.push(`Longest quiet spell: ${longest} moves`);
  const kills = new Map<string, number>();
  for (const e of captures) kills.set(e.id, (kills.get(e.id) ?? 0) + 1);
  const champion = [...kills].sort((a, b) => b[1] - a[1])[0];
  if (champion && champion[1] >= 2) {
    const start = pieces[0]!.find((p) => p.id === champion[0])!;
    lines.push(`Champion: the ${side(start.color)} ${start.square} ${pieceName[start.type]} took ${champion[1]}`);
  }
  return lines;
}

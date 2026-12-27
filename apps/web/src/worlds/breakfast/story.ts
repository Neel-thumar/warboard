/** The voice: a war correspondent who takes crockery entirely seriously. A first sketch. */
import type { Beat, PieceSymbol, Result } from '@chess/core';

const EGGS: Record<string, string> = { a: 'Dot', b: 'Percy', c: 'Small Agnes', d: 'Benedict', e: 'Humphrey', f: 'Florentine', g: 'Pip', h: 'the late riser' };
const DARK: Record<string, string> = { a: 'Coal', b: 'Bruno', c: 'Nutkin', d: 'Maran', e: 'Old Penny', f: 'Smudge', g: 'Tar', h: 'Clinker' };
const REST: Record<string, string> = {
  wnb: 'Buttermilk', wng: 'Clotted Jack', wbc: 'the Dean', wbf: 'Father Salt', wra: 'the Duchess of Crumpet', wrh: 'Sir Two-Slice', wqd: 'Queen Assam', wke: 'King Peppercorn',
  bnb: 'Dregs', bng: 'Sour Molly', bbc: 'the Inspector', bbf: 'Brother Cayenne', bra: 'the Foundry', brh: 'Big Element', bqd: 'the Black Kettle', bke: 'Old Grindstone',
};
export const character = (id: string, type: PieceSymbol) =>
  id[1] === 'p' ? (id[0] === 'w' ? EGGS : DARK)[id[2]!]! + (type === 'p' ? '' : ', hatched') : (REST[id.slice(0, 3)] ?? id);

export const opening = () => 'Twenty to six. The house is asleep. The crockery is not.';
export function narrate(beats: readonly Beat[]) {
  const b = beats.at(-1);
  if (!b?.capture) return '';
  if (b.facts.includes('firstBlood')) return `The first loss of the morning: ${character(b.capture.id, b.capture.type)}. It will not come out in the wash.`;
  return '';
}
export function epilogue(result: Result, beats: readonly Beat[]) {
  const n = beats.filter((b) => b.capture).length;
  const title = result.winner === 'w' ? 'The China will serve' : result.winner === 'b' ? 'The Iron will serve' : 'Nobody will serve';
  return { title, text: `${n} broken. Breakfast is at seven.` };
}

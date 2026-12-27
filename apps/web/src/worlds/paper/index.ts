import type { Color, PieceSymbol } from '@chess/core';
import type { WorldModule } from '../types';
import { PaperWorld } from './world';

const word: Record<PieceSymbol, string> = { p: 'page', n: 'horse', b: 'bishop', r: 'tower', q: 'queen', k: 'king' };
const sides: Record<Color, string> = { w: 'the House of Morning', b: 'the House of Evening' };

/** The Paper Crown. Prototype: words, interface and ending are placeholders. */
const paper: WorldModule = {
  id: 'paper',
  title: 'The Paper Crown',
  sides,
  character: (id, type) => `the ${word[type]} of ${id[0] === 'w' ? 'Morning' : 'Evening'}`,
  pieceWord: word,
  narrate: () => '',
  opening: () => 'Once there was one paper crown, and two who had measured for it.',
  epilogue: () => ({ title: 'The book closes', text: '' }),
  caption: () => '',
  create: (host) => new PaperWorld(host),
  Hud: () => null,
  Promotion: () => null,
  skin: 'world-paper',
  secrets: {},
};
export default paper;

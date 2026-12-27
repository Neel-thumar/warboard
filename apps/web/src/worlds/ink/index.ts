import type { PieceSymbol } from '@chess/core';
import type { WorldModule } from '../types';
import { InkWorld } from './world';

const NAMES: Record<PieceSymbol, string> = {
  p: 'the walker', n: 'the horse', b: 'the heron priest', r: 'the old wall', q: 'the dancer', k: 'the old man',
};

const ink: WorldModule = {
  id: 'ink',
  title: 'The Unfinished Scroll',
  sides: { w: 'the Pale', b: 'the Dark' },
  character: (id, type) => `${NAMES[type]} of the ${id[2]} file`,
  pieceWord: { p: 'walker', n: 'horse', b: 'heron priest', r: 'wall', q: 'dancer', k: 'old man' },
  narrate: () => '',
  opening: () => 'He left the brush wet.',
  epilogue: (result) => ({ title: 'The scroll is finished', text: result.winner ? `It was finished by ${result.winner === 'w' ? 'the Pale' : 'the Dark'}.` : 'Nobody wanted the last stroke.' }),
  caption: () => '',
  create: (host) => new InkWorld(host),
  Hud: () => null,
  Promotion: () => null,
  skin: 'skin-ink',
  secrets: {},
};
export default ink;

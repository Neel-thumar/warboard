/** The professional board: no story, only chess. */
import type { WorldModule } from '../types';
import { Hud, Promotion } from './Hud';
import { WORD, caption, epilogue, narrate, opening } from './words';
import { ClassicWorld } from './world';

const classic: WorldModule = {
  id: 'classic',
  title: 'The Board',
  sides: { w: 'White', b: 'Black' },
  character: () => '',
  pieceWord: WORD,
  narrate, opening, epilogue, caption,
  create: (host) => new ClassicWorld(host),
  Hud, Promotion,
  skin: 'skin-classic',
  secrets: {},
};
export default classic;

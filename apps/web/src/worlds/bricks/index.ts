import type { WorldModule } from '../types';
import { Hud, Promotion } from './Hud';
import './bricks.css';
import { SIDES, WORD, caption, character, epilogue, narrate, opening } from './voice';
import { BrickWorld } from './world';
import { secrets } from './secrets';
import { loadRoom } from './room';

/** Without the room (a broken download) the game still has its board. */
const room = await loadRoom().catch((e: unknown) => { console.warn('The bedroom did not arrive.', e); return null; });

export default {
  id: 'bricks',
  title: 'The Brick Rebellion',
  sides: SIDES,
  character, narrate, opening, epilogue, caption,
  pieceWord: WORD,
  create: (host) => new BrickWorld(host, room),
  Hud, Promotion,
  skin: 'skin-bricks',
  secrets,
} satisfies WorldModule;

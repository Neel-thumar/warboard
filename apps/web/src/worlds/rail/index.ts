import type { WorldModule } from '../types';
import './font.css';
import { Hud, Promotion } from './Hud';
import './rail.css';
import { SIDES, WORD, caption, character, epilogue, narrate, opening } from './voice';
import { RailWorld } from './world';
import { SECRETS } from './yard';

const rail: WorldModule = {
  id: 'rail',
  title: 'The Last Train',
  sides: SIDES,
  character,
  pieceWord: WORD,
  narrate, opening, epilogue, caption,
  create: (host) => new RailWorld(host),
  Hud, Promotion,
  skin: 'skin-rail',
  secrets: SECRETS,
};
export default rail;

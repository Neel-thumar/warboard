import type { WorldModule } from '../types';
import { PaperHud, PaperPromotion } from './Hud';
import { SECRETS } from './life';
import { caption, character, epilogue, narrate, opening } from './voice';
import { PaperWorld } from './world';

const paper: WorldModule = {
  id: 'paper',
  title: 'The Paper Crown',
  sides: { w: 'the House of Morning', b: 'the House of Evening' },
  character,
  pieceWord: { p: 'page', n: 'horse', b: 'bishop', r: 'tower', q: 'queen', k: 'king' },
  narrate,
  opening,
  epilogue,
  caption,
  create: (host) => new PaperWorld(host),
  Hud: PaperHud,
  Promotion: PaperPromotion,
  skin: 'world-paper',
  secrets: SECRETS,
};
export default paper;

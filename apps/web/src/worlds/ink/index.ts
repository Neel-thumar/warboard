import type { WorldModule } from '../types';
import { InkHud, InkPromotion } from './Hud';
import '@fontsource/fondamento/latin-400.css';
import './ink.css';
import { caption, character, epilogue, narrate, opening, SIDES, WORD } from './voice';
import { InkWorld } from './world';

const ink: WorldModule = {
  id: 'ink',
  title: 'The Unfinished Scroll',
  sides: SIDES,
  character,
  pieceWord: WORD,
  narrate,
  opening,
  epilogue,
  caption,
  create: (host) => new InkWorld(host),
  Hud: InkHud,
  Promotion: InkPromotion,
  skin: 'skin-ink',
  secrets: {
    bird: 'What flies can fly.',
    moon: 'It does not have to be full.',
    line: 'Somebody stopped in the middle of a hill. One could help.',
    seal: 'Its place is kept. Nothing else grows there.',
    reed: 'One drop, and then nothing for a while.',
  },
};
export default ink;

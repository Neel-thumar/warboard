/** The Apprentice's Mistake: a chalked board on a cellar floor, and two armies who read aloud from the wrong page. */
import '@fontsource/almendra/latin-400.css';
import '@fontsource/almendra/latin-700.css';
import type { WorldModule } from '../types';
import { Hud, Promotion } from './Hud';
import { SIDES, WORD, caption, character, epilogue, narrate, opening } from './voice';
import { MagicWorld } from './world';

const magic: WorldModule = {
  id: 'magic',
  title: 'The Apprentice’s Mistake',
  sides: SIDES,
  character,
  pieceWord: WORD,
  narrate, opening, epilogue, caption,
  create: (host) => new MagicWorld(host),
  Hud, Promotion,
  skin: 'skin-magic',
  secrets: {
    jar: 'The jars are listening. The next spell is, too.',
    page: 'Read on, a few pages further than one should.',
    wand: 'It has something to say for itself, the third time.',
    dark: 'Somebody here sees better without candles.',
    chorus: 'Three of them together are a beginning.',
    again: 'Seven times, and one of them remembers.',
    broom: 'Do nothing at all, for longer than is comfortable.',
  },
};
export default magic;

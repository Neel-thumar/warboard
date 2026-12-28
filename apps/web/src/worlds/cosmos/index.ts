import type { WorldModule } from '../types';
import { Hud, Promotion } from './Hud';
import './cosmos.css';
import { SIDES, WORD, caption, character, epilogue, narrate, opening } from './voice';
import { CosmosWorld } from './world';

const cosmos: WorldModule = {
  id: 'cosmos',
  title: 'The Event Horizon',
  sides: SIDES,
  character,
  pieceWord: WORD,
  narrate, opening, epilogue, caption,
  create: (host) => new CosmosWorld(host),
  Hud, Promotion,
  skin: 'skin-cosmos',
  secrets: {
    figure: 'Some of the stars have a letter. Letters have an order.',
    gift: 'It takes and takes. Five times, perhaps, and then it is embarrassed.',
    rim: 'Nobody who fell in is quite gone. Knock.',
    moon: 'A moon can be pushed. Four quick pushes are too many.',
    eclipse: 'Two suns, touched one after the other.',
    comet: 'Leave everything alone for a while, and look up.',
  },
};
export default cosmos;

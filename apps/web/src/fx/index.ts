import type { FxModule } from '../contract';
import { Ambient } from './Ambient';
import { createDirector } from './director';
import './fx.css';

export { Ambient, createDirector };

const fx: FxModule = { createDirector, Ambient };
export default fx;

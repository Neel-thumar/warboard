/** One line per object on the table. A new world: a file beside this one, a line here, its size in `layout.ts`. */
import type { Thing } from '../layout';
import { breakfast } from './breakfast';
import { ink } from './ink';
import type { Kind } from './kind';
import { paper } from './paper';
import { story } from './story';

export const KINDS: Record<Thing, Kind> = { breakfast, paper, ink, story };

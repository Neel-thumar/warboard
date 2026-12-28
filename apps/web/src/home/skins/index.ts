/** Every world's clothes for the first page. */
import type { WorldId } from '@chess/core';
import { breakfast } from './breakfast';
import { cosmos } from './cosmos';
import { ink } from './ink';
import { magic } from './magic';
import { paper } from './paper';
import { rail } from './rail';
import type { Skin } from './types';
import { wood } from './wood';

export const SKIN: Record<WorldId, Skin> = { classic: wood, breakfast, paper, ink, magic, rail, cosmos };

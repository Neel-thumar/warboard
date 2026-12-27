import type { Color, Match, WorldId } from '@chess/core';

/** One chapter: a real position with a reason to fight. */
export type Chapter = {
  id: string;
  title: string;
  world: WorldId;
  teaser: string;
  /** Shown before starting, in plain words. */
  goal: string;
  before: string;
  start?: string;
  you: Color;
  opponent: string;
  done(match: Match): boolean;
};

export const CHAPTERS: Chapter[] = [];

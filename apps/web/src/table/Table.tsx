/** The dark table with three objects. The scene is drawn by tableScene; the words are real buttons. */
import { WORLD_IDS, type WorldId } from '@chess/core';
import type { MotionSetting } from '../state/storage';
import { CHAPTERS } from '../story/chapters';
import { BLURBS } from '../worlds/blurbs';

export type TableProps = {
  /** The object that was picked up, while its question is on screen. */
  held: WorldId | null;
  /** A game has begun: fade away. */
  gone: boolean;
  /** Hidden details found so far, as "world:secret". */
  found: string[];
  motion: MotionSetting;
  unfinished: { world: WorldId; resume(): void } | null;
  onTake(world: WorldId): void;
  onStory(): void;
};

export function Table({ held, gone, unfinished, onTake, onStory }: TableProps) {
  return (
    <main className={`table ${gone ? 'gone' : ''}`} inert={gone || !!held}>
      <h1>Small Wars</h1>
      {WORLD_IDS.map((id) => (
        <button key={id} type="button" className="action" onClick={() => onTake(id)}>{BLURBS[id].object}: {BLURBS[id].title}</button>
      ))}
      {unfinished && <button type="button" className="action primary" onClick={unfinished.resume}>Go back to {BLURBS[unfinished.world].title}</button>}
      {CHAPTERS.length > 0 && <button type="button" className="action" onClick={onStory}>A longer story</button>}
    </main>
  );
}

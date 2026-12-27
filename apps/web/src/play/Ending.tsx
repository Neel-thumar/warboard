import type { HudAction } from '../worlds/types';
import { ActionButton } from '../ui/ActionButton';

type Props = { title: string; text: string; fact: string; actions: HudAction[]; onClose(): void };

/** The last words. It leaves the final picture in sight and can be put away. */
export function Ending({ title, text, fact, actions, onClose }: Props) {
  return (
    <section className="ending" aria-label="The end of the game">
      <button type="button" className="ending-close" aria-label="Look at the board" onClick={onClose}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 7l6 6 6-6" /></svg>
      </button>
      <h2>{title}</h2>
      {text && <p className="ending-text">{text}</p>}
      <p className="ending-fact">{fact}</p>
      <div className="actions">{actions.map((a) => <ActionButton key={a.id} action={a} />)}</div>
    </section>
  );
}

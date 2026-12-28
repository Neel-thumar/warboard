/** The five opponents on a flight of stairs: the higher they stand, the better they play. */
import { useState, type CSSProperties } from 'react';
import { Face, OPPONENTS, type OpponentId } from '../opponents';
import { sound } from '../state/sound';
import { tones } from './tones';

const LEVELS: Record<OpponentId, string> = { semolina: 'Beginner', hortense: 'Casual', undercroft: 'Steady', tallow: 'Strong', inch: 'Strongest' };

export function Stairs({ against, onPlay }: { against: string; onPlay(id: OpponentId): void }) {
  const [id, setId] = useState<OpponentId>(OPPONENTS.find((o) => o.id === against)?.id ?? OPPONENTS[0]!.id);
  const [near, setNear] = useState<OpponentId | null>(null);
  /** Every touch gets another greeting. */
  const [turn, setTurn] = useState(0);
  const who = OPPONENTS.find((o) => o.id === id)!, hello = who.lines.greeting[turn % who.lines.greeting.length]!;
  return (
    <section className="stairs" data-part="people" data-tone="dark" aria-label="Opponents">
      <div className="stairs-words">
        <h2>Who sits down with you?</h2>
        <p className="stairs-hello" key={`${id}${turn}`}>“{hello}”</p>
        <p className="stairs-who"><b>{who.name}</b>, {who.what}. {who.plays}</p>
        <button type="button" className="enter" onClick={() => onPlay(id)}>Play {who.name}</button>
      </div>
      <div className="flight" role="radiogroup" aria-label="Opponents, from gentle to strong">
        {OPPONENTS.map((o, i) => (
          <button
            key={o.id} type="button" role="radio" aria-checked={o.id === id} className="step" style={{ '--i': i } as CSSProperties}
            onPointerEnter={() => setNear(o.id)} onPointerLeave={() => setNear(null)}
            onClick={() => { sound.unlock(); tones.classic(1 - i * 0.2); setTurn(o.id === id ? turn + 1 : 0); setId(o.id); }}
          >
            <Face id={o.id} mood={o.id === id ? 'pleased' : near === o.id ? 'surprised' : 'calm'} />
            <span><b>{o.name}</b><small>{LEVELS[o.id]}</small></span>
          </button>
        ))}
      </div>
    </section>
  );
}

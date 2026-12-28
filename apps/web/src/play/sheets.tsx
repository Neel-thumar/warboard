/** Small dialogs shared by every world: settings, the story so far, the finished picture. */
import type { Beat } from '@chess/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { MotionSetting, Settings } from '../state/storage';
import { Sheet } from '../ui/Sheet';
import type { WorldModule } from '../worlds/types';
import { drawPoster, keepPoster, type PosterText } from './poster';

export function SettingsSheet({ settings, reduced, onChange, onClose }: {
  settings: Settings; reduced: boolean; onChange(patch: Partial<Settings>): void; onClose(): void;
}) {
  const motion = settings.motion ?? (reduced ? 'calm' : 'full');
  const words: [Exclude<MotionSetting, null>, string, string][] = [
    ['full', 'Every scene', 'acting, camera and all'],
    ['calm', 'Calm', 'still camera, gentle scenes'],
    ['off', 'No scenes', 'pieces simply arrive'],
  ];
  const toggle = (key: 'hints' | 'coords' | 'autoFlip' | 'tactical' | 'plan' | 'speed', label: string) => (
    <label className="check">
      <input type="checkbox" checked={settings[key]} onChange={(e) => onChange({ [key]: e.target.checked })} />
      <span>{label}</span>
    </label>
  );
  return (
    <Sheet title="How it is told" className="settings" onClose={onClose}>
      <fieldset>
        <legend>Scenes</legend>
        {words.map(([id, label, note]) => (
          <label key={id} className="check">
            <input type="radio" name="motion" checked={motion === id} onChange={() => onChange({ motion: id })} />
            <span>{label} <small>{note}</small></span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Sound</legend>
        <label className="check">
          <input type="checkbox" checked={settings.sound} onChange={(e) => onChange({ sound: e.target.checked })} />
          <span>Play sound</span>
        </label>
        <input
          type="range" min={0} max={1} step={0.05} aria-label="Volume"
          value={settings.volume} disabled={!settings.sound}
          onChange={(e) => onChange({ volume: Number(e.target.value) })}
        />
      </fieldset>
      <fieldset>
        <legend>Board</legend>
        {toggle('hints', 'Show where a piece can go')}
        {toggle('speed', 'Speed mode: no animation, instant replies, always a queen')}
        {toggle('plan', 'Premove: move while the other side thinks')}
        {toggle('tactical', 'Plain board (top view in 3D worlds)')}
        {toggle('coords', 'Letters and numbers on the plain board')}
        {toggle('autoFlip', 'Turn the table after each move (two players)')}
      </fieldset>
      <div className="actions"><button type="button" className="action primary" onClick={onClose}>Done</button></div>
    </Sheet>
  );
}

/** The game as the storyteller tells it; every line is a place to return to. */
export function StorySheet({ mod, opening, goal, beats, view, onView, onCopy, onClose }: {
  mod: WorldModule; opening: string; goal?: string | undefined; beats: Beat[]; view: number; onView(ply: number): void; onCopy(): Promise<boolean>; onClose(): void;
}) {
  const [copied, setCopied] = useState('');
  const lines = useMemo(() => beats.map((_, i) => mod.narrate(beats.slice(0, i + 1))), [mod, beats]);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' }), []);
  return (
    <Sheet title="The story so far" className="story" onClose={onClose}>
      {goal && <p className="goal">{goal}</p>}
      <ol ref={list}>
        <li><button type="button" aria-current={view === 0 || undefined} onClick={() => onView(0)}><b /><span>{opening}</span></button></li>
        {beats.map((b, i) => (
          <li key={b.ply} className={b.color}>
            <button type="button" aria-current={view === b.ply || undefined} onClick={() => onView(b.ply)}>
              <b>{b.color === 'w' ? `${Math.ceil(b.ply / 2)}. ` : ''}{b.san}</b>
              {lines[i] && <span>{lines[i]}</span>}
            </button>
          </li>
        ))}
      </ol>
      <div className="actions">
        {beats.length > 0 && <button type="button" className="action" onClick={() => void onCopy().then((ok) => setCopied(ok ? 'Copied' : 'Could not copy'))}>{copied || 'Copy the game'}</button>}
        <button type="button" className="action primary" data-autofocus onClick={onClose}>Close</button>
      </div>
    </Sheet>
  );
}

export function PosterSheet({ picture, text, onClose }: { picture: HTMLCanvasElement; text: PosterText; onClose(): void }) {
  const [poster, setPoster] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    let url = '';
    let gone = false;
    document.fonts.ready.then(() => drawPoster(picture, text)).then((blob) => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      setPoster({ blob, url });
    }, () => {});
    return () => {
      gone = true;
      URL.revokeObjectURL(url);
    };
  }, []);
  return (
    <Sheet title="What remains" className="poster" onClose={onClose}>
      {poster ? <img src={poster.url} alt={`${text.title}. ${text.names}. ${text.fact}.`} /> : <div className="poster-empty" />}
      <div className="actions">
        <button type="button" className="action" onClick={onClose}>Close</button>
        <button type="button" className="action primary" data-autofocus disabled={!poster} onClick={() => poster && keepPoster(poster.blob)}>Keep it</button>
      </div>
    </Sheet>
  );
}

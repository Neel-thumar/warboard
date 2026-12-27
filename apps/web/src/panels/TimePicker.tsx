import type { TimeControl } from '@chess/core';
import { useState } from 'react';

const PRESETS: (TimeControl | null)[] = [
  null,
  { minutes: 1, increment: 0 },
  { minutes: 3, increment: 2 },
  { minutes: 5, increment: 0 },
  { minutes: 10, increment: 0 },
  { minutes: 15, increment: 10 },
];
const timeLabel = (t: TimeControl | null) => (t ? `${t.minutes}+${t.increment}` : 'No clock');
const clamp = (value: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(value)) || min));

export function TimePicker({ value, onChange }: { value: TimeControl | null; onChange: (value: TimeControl | null) => void }) {
  const [custom, setCustom] = useState(!PRESETS.some((p) => timeLabel(p) === timeLabel(value)));
  const set = (patch: Partial<TimeControl>) => onChange({ minutes: 10, increment: 0, ...value, ...patch });

  return (
    <>
      <h3>Time</h3>
      <div className="picker">
        {PRESETS.map((t) => (
          <button
            key={timeLabel(t)}
            type="button"
            aria-pressed={!custom && timeLabel(t) === timeLabel(value)}
            onClick={() => {
              setCustom(false);
              onChange(t);
            }}
          >
            {timeLabel(t)}
          </button>
        ))}
        <button type="button" aria-pressed={custom} onClick={() => { setCustom(true); set({}); }}>
          Custom
        </button>
      </div>
      {custom && (
        <div className="custom">
          <label>
            Minutes
            <input type="number" min={1} max={180} value={value?.minutes ?? 10} onChange={(e) => set({ minutes: clamp(e.target.value, 1, 180) })} />
          </label>
          <label>
            Seconds per move
            <input type="number" min={0} max={60} value={value?.increment ?? 0} onChange={(e) => set({ increment: clamp(e.target.value, 0, 60) })} />
          </label>
        </div>
      )}
    </>
  );
}

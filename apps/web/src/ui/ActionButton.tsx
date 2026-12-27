import { useEffect, useRef, useState } from 'react';
import type { HudAction } from '../worlds/types';

const HOLD_MS = 900;

/**
 * Any HUD action as a button. `hold` actions (resign) fire after being held; keyboard users confirm instead.
 * Worlds style it: `.action`, `[data-id]`, `.holding` (--hold is the duration).
 */
export function ActionButton({ action, className = '', children }: { action: HudAction; className?: string; children?: React.ReactNode }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [holding, setHolding] = useState(false);
  const stop = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  // The button may go away while it is held; that must not fire afterwards.
  useEffect(() => () => clearTimeout(timer.current), []);
  const hold = action.hold && {
    title: `Hold to ${action.label.toLowerCase()}`,
    style: { '--hold': `${HOLD_MS}ms` } as React.CSSProperties,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button) return;
      setHolding(true);
      timer.current = setTimeout(() => {
        setHolding(false);
        action.run();
      }, HOLD_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0 && window.confirm(`${action.label}?`)) action.run();
    },
  };
  return (
    <button
      type="button"
      data-id={action.id}
      className={`action ${action.primary ? 'primary' : ''} ${action.hold ? 'hold' : ''} ${holding ? 'holding' : ''} ${className}`}
      disabled={action.disabled}
      aria-label={children ? action.label : undefined}
      {...(hold || { onClick: action.run })}
    >
      {children ?? action.label}
    </button>
  );
}

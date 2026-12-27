import { useEffect, useRef, useState } from 'react';

/** Acts after being held for a second. Keyboard users get a confirm dialog instead. */
export function HoldButton({ label, disabled, onConfirm }: { label: string; disabled: boolean; onConfirm: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [holding, setHolding] = useState(false);
  const stop = () => {
    clearTimeout(timer.current);
    setHolding(false);
  };
  // The button goes away when the game ends; a hold in progress must not fire afterwards.
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={holding ? 'hold holding' : 'hold'}
      disabled={disabled}
      title={`Hold to ${label.toLowerCase()}`}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        setHolding(true);
        timer.current = setTimeout(() => {
          setHolding(false);
          onConfirm();
        }, 1000);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={(e) => e.detail === 0 && window.confirm(`${label}?`) && onConfirm()}
    >
      <small>Hold: </small>
      {label}
    </button>
  );
}

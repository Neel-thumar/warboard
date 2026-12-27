import type { HudAction } from '../worlds/types';

/** Any HUD action as a button. Worlds style it: `.action`, `.primary`, `[data-id]`. */
export function ActionButton({ action, className = '', children }: { action: HudAction; className?: string; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      data-id={action.id}
      className={`action ${action.primary ? 'primary' : ''} ${className}`}
      disabled={action.disabled}
      aria-label={children ? action.label : undefined}
      onClick={action.run}
    >
      {children ?? action.label}
    </button>
  );
}

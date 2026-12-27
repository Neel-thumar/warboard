import { useEffect, useRef, type ReactNode } from 'react';

type Props = { title: string; className?: string; onClose: () => void; children: ReactNode };

/** A dialog in the current world's paper and type. */
export function Sheet({ title, className = '', onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) {
      opener.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
      dialog.scrollTop = 0;
    }
    return () => {
      // React removes the dialog without closing it, which would drop focus on <body>.
      // Deferred, so that nothing happens on StrictMode's test unmount.
      setTimeout(() => {
        if (dialog.isConnected || document.querySelector('dialog[open]')) return;
        const from = opener.current;
        if (from && from !== document.body && from.isConnected && !from.matches(':disabled')) from.focus();
        else document.querySelector<HTMLElement>('.board [tabindex="0"]')?.focus();
      });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`sheet ${className}`}
      aria-label={title}
      onClose={onClose}
      onPointerDown={(e) => e.target === ref.current && ref.current.close()}
    >
      <div className="sheet-body">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

import { useEffect, useRef, type ReactNode } from 'react';

type Props = { title: string; className?: string; onClose: () => void; children: ReactNode };

export function Modal({ title, className = '', onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) {
      opener.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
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
    <dialog ref={ref} className={`modal ${className}`} aria-label={title} onClose={onClose}>
      <h2>{title}</h2>
      {children}
    </dialog>
  );
}

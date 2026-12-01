import { useEffect, type ReactNode } from 'react';

interface Props {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  width?: number;
  align?: 'center' | 'top';
}

export function Modal({ open, onClose, children, width = 420, align = 'center' }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center px-4 ${align === 'top' ? 'items-start pt-[14vh]' : 'items-center'}`}
      style={{ backgroundColor: 'rgba(15, 15, 15, 0.35)' }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="w-full rounded-xl overflow-hidden max-h-[80vh] flex flex-col"
        style={{ maxWidth: width, backgroundColor: 'var(--bg-canvas)', boxShadow: 'var(--modal-shadow)' }}
      >
        {children}
      </div>
    </div>
  );
}

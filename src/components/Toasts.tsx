import { useUi } from '../state/ui';

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] pointer-events-none flex flex-col items-center">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="px-3 py-1.5 rounded-md text-[12px] font-medium mb-2"
          style={{ backgroundColor: 'var(--text-primary)', color: 'var(--bg-canvas)' }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

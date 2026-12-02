import { create } from 'zustand';
import { Modal } from './Modal';

/**
 * In-app confirmation dialog. Used instead of window.confirm(), which is not reliable inside the
 * desktop webview (it can silently return false, making "delete" look like it does nothing).
 */
interface ConfirmState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
  resolve: ((ok: boolean) => void) | null;
}

const useConfirmStore = create<ConfirmState>(() => ({
  open: false,
  title: '',
  message: '',
  confirmLabel: '확인',
  danger: false,
  resolve: null,
}));

export function confirmDialog(opts: { title: string; message?: string; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirmStore.getState().resolve?.(false);
    useConfirmStore.setState({
      open: true,
      title: opts.title,
      message: opts.message ?? '',
      confirmLabel: opts.confirmLabel ?? '확인',
      danger: opts.danger ?? false,
      resolve,
    });
  });
}

export function ConfirmDialogHost() {
  const s = useConfirmStore();
  const close = (ok: boolean) => {
    s.resolve?.(ok);
    useConfirmStore.setState({ open: false, resolve: null });
  };
  return (
    <Modal open={s.open} onClose={() => close(false)} width={400}>
      <div className="p-5 space-y-4" onKeyDown={(e) => e.key === 'Enter' && close(true)}>
        <div className="text-[14.5px] font-semibold">{s.title}</div>
        {s.message && (
          <p className="text-[12.5px] leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
            {s.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={() => close(false)} className="text-[13px] px-3 py-1.5 rounded hover-bg" style={{ color: 'var(--text-secondary)' }}>
            취소
          </button>
          <button
            autoFocus
            onClick={() => close(true)}
            className="text-[13px] px-3.5 py-1.5 rounded font-medium text-white"
            style={{ backgroundColor: s.danger ? 'var(--danger)' : 'var(--accent)' }}
          >
            {s.confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Shortcut: first line becomes the title, the rest the message. Destructive by default. */
export function askConfirm(text: string, confirmLabel = '삭제') {
  const [title, ...rest] = text.split(/\r?\n/);
  return confirmDialog({ title, message: rest.join('\n').trim(), confirmLabel, danger: true });
}

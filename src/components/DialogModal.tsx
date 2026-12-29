import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { AlertTriangle, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore.js';
import { Button } from '../ui/index.js';

export type DialogRequest =
  | {
      kind: 'alert';
      title: string;
      message: string;
      confirmLabel?: string;
      resolve: () => void;
    }
  | {
      kind: 'confirm';
      title: string;
      message: string;
      confirmLabel?: string;
      cancelLabel?: string;
      danger?: boolean;
      resolve: (ok: boolean) => void;
    }
  | {
      kind: 'prompt';
      title: string;
      message?: string;
      defaultValue?: string;
      placeholder?: string;
      confirmLabel?: string;
      cancelLabel?: string;
      required?: boolean;
      resolve: (value: string | null) => void;
    }
  | {
      kind: 'type-confirm';
      title: string;
      message: string;
      expectedName: string;
      confirmLabel?: string;
      cancelLabel?: string;
      resolve: (ok: boolean) => void;
    };

interface DialogStoreState {
  active: DialogRequest | null;
  pending: DialogRequest[];
  cancelAll: () => void;
  open: (req: DialogRequest) => void;
  close: () => void;
}

export const useDialogStore = create<DialogStoreState>((set, get) => ({
  active: null,
  pending: [],
  open: (request) => set(state => state.active ? { pending: [...state.pending, request] } : { active: request }),
  close: () => set(state => ({ active: state.pending[0] ?? null, pending: state.pending.slice(1) })),
  cancelAll: () => {
    const { active, pending } = get(); set({ active: null, pending: [] });
    for (const request of active ? [active, ...pending] : pending) {
      if (request.kind === 'alert') request.resolve();
      else if (request.kind === 'prompt') request.resolve(null);
      else request.resolve(false);
    }
  },
}));

export function uiAlert(message: string, title = 'Notice'): Promise<void> {
  return new Promise((resolve) => {
    useDialogStore.getState().open({ kind: 'alert', title, message, resolve });
  });
}

export function uiConfirm(
  message: string,
  opts?: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean },
): Promise<boolean> {
  return new Promise((resolve) => {
    useDialogStore.getState().open({
      kind: 'confirm',
      title: opts?.title ?? 'Confirm Action',
      message,
      confirmLabel: opts?.confirmLabel,
      cancelLabel: opts?.cancelLabel,
      danger: opts?.danger,
      resolve,
    });
  });
}

export function uiPrompt(
  title: string,
  opts?: {
    message?: string;
    defaultValue?: string;
    placeholder?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    required?: boolean;
  },
): Promise<string | null> {
  return new Promise((resolve) => {
    useDialogStore.getState().open({
      kind: 'prompt',
      title,
      message: opts?.message,
      defaultValue: opts?.defaultValue,
      placeholder: opts?.placeholder,
      confirmLabel: opts?.confirmLabel,
      cancelLabel: opts?.cancelLabel,
      required: opts?.required,
      resolve,
    });
  });
}

export function uiConfirmWithTypedName(opts: {
  title: string;
  message: string;
  expectedName: string;
  confirmLabel?: string;
  cancelLabel?: string;
}): Promise<boolean> {
  return new Promise((resolve) => {
    useDialogStore.getState().open({
      kind: 'type-confirm',
      title: opts.title,
      message: opts.message,
      expectedName: opts.expectedName,
      confirmLabel: opts.confirmLabel ?? 'Delete Permanently',
      cancelLabel: opts.cancelLabel ?? 'Cancel',
      resolve,
    });
  });
}

export function DialogModal() {
  const { active, close } = useDialogStore();
  const [inputValue, setInputValue] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const sessionToken = useAppStore(state => state.sessionToken);
  useEffect(() => () => useDialogStore.getState().cancelAll(), [sessionToken]);

  useEffect(() => {
    if (!active) return;
    setInputValue(active.kind === 'prompt' ? (active.defaultValue ?? '') : '');
    const previousFocus = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(active.kind === 'prompt' || active.kind === 'type-confirm' ? 'input' : 'button')?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        const controls = [...(formRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? [])];
        const first = controls[0], last = controls.at(-1);
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
      }
      if (e.key === 'Escape') {
        close();
        if (active.kind === 'alert') active.resolve();
        else if (active.kind === 'confirm' || active.kind === 'type-confirm') active.resolve(false);
        else active.resolve(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', onKeyDown); if (previousFocus?.isConnected) previousFocus.focus(); };
  }, [active, close]);

  if (!active) return null;

  const handleCancel = () => {
    close();
    if (active.kind === 'alert') active.resolve();
    else if (active.kind === 'confirm' || active.kind === 'type-confirm') active.resolve(false);
    else active.resolve(null);
  };

  const canSubmit =
    active.kind === 'type-confirm'
      ? inputValue.trim() === active.expectedName.trim()
      : active.kind === 'prompt' && active.required
        ? inputValue.trim().length > 0
        : true;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    close();
    if (active.kind === 'alert') active.resolve();
    else if (active.kind === 'confirm' || active.kind === 'type-confirm') active.resolve(true);
    else active.resolve(inputValue);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={active.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="max-h-[85dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--pp-border)] pb-3">
          <div className="flex items-center gap-2">
            {active.kind === 'type-confirm' || (active.kind === 'confirm' && active.danger) ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--pp-danger)]" />
            ) : null}
            <h2 className="m-0 text-sm font-bold text-[var(--pp-text)]">{active.title}</h2>
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={handleCancel}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {'message' in active && active.message ? (
          <p className="m-0 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--pp-text-muted)]">
            {active.message}
          </p>
        ) : null}

        {active.kind === 'prompt' ? (
          <input
            autoFocus
            type="text"
            value={inputValue}
            placeholder={active.placeholder}
            onChange={(e) => setInputValue(e.target.value)}
            className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)] focus:border-[var(--pp-accent)] focus:outline-none"
          />
        ) : null}

        {active.kind === 'type-confirm' ? (
          <div className="space-y-1.5">
            <label className="block text-xs text-[var(--pp-text-muted)]">
              Type <span className="font-mono font-semibold text-[var(--pp-text)]">{active.expectedName}</span> to confirm:
            </label>
            <input
              autoFocus
              type="text"
              value={inputValue}
              placeholder={active.expectedName}
              onChange={(e) => setInputValue(e.target.value)}
              className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)] focus:border-[var(--pp-danger)] focus:outline-none"
            />
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-[var(--pp-border)] pt-3">
          {active.kind !== 'alert' ? (
            <Button type="button" size="sm" variant="ghost" onClick={handleCancel}>
              {active.cancelLabel ?? 'Cancel'}
            </Button>
          ) : null}
          <Button
            type="submit"
            size="sm"
            variant={
              active.kind === 'type-confirm' || (active.kind === 'confirm' && active.danger)
                ? 'danger'
                : 'primary'
            }
            disabled={!canSubmit}
          >
            {active.confirmLabel ?? (active.kind === 'alert' ? 'OK' : 'Confirm')}
          </Button>
        </div>
      </form>
    </div>
  );
}

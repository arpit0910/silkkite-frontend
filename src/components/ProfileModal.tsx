import { useQueryClient } from '@tanstack/react-query';
import { LogOut, User, X } from 'lucide-react';
import { Badge, Button } from '../ui/index.js';
import { useAppStore } from '../store/useAppStore.js';

interface ProfileModalProps {
  user?: {
    userId: string;
    email: string;
    displayName: string;
    organisationId: string;
    role: string;
  };
  organisation?: { id: string; name: string } | null;
}

export function ProfileModal({ user, organisation }: ProfileModalProps) {
  const queryClient = useQueryClient();
  const { profileModalOpen, setProfileModalOpen, setAuthModalOpen, setAuthToken } = useAppStore();

  if (!profileModalOpen) return null;

  return (
    <div
      role="dialog"
      aria-label="User profile"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md overflow-hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <User className="h-4 w-4 text-[var(--pp-accent)]" />
            <h2 className="text-sm font-semibold text-[var(--pp-text)]">User Profile</h2>
          </div>
          <button
            type="button"
            aria-label="Close user profile"
            onClick={() => setProfileModalOpen(false)}
            className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4 text-xs">
          <div className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div>
              <div className="text-sm font-semibold text-[var(--pp-text)]">
                {user?.displayName || user?.email || 'Signed-in User'}
              </div>
              <div className="text-[var(--pp-text-muted)]">{user?.email}</div>
            </div>
            {user?.role ? <Badge tone="neutral">{user.role}</Badge> : null}
          </div>

          <div className="grid grid-cols-2 gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
            <div>
              <div className="text-[10px] uppercase text-[var(--pp-text-muted)]">User ID</div>
              <div className="truncate font-mono text-[var(--pp-text)]">{user?.userId ?? '—'}</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-[var(--pp-text-muted)]">Team / Org</div>
              <div className="truncate text-[var(--pp-text)]">
                {organisation?.name ?? user?.organisationId ?? '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--pp-border)] px-4 py-3">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setProfileModalOpen(false);
              setAuthModalOpen(true, 'login');
            }}
          >
            Switch Account
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => {
              setAuthToken(null);
              setProfileModalOpen(false);
              queryClient.invalidateQueries();
            }}
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
}

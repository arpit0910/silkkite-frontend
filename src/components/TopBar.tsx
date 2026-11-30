import { useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Environment, Workspace } from '../contracts/index.js';
import { Button } from '../ui/index.js';
import { Menu, Monitor, Moon, Plus, Search, Settings, User, UserPlus, Users } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { uiAlert, uiPrompt } from './DialogModal.js';
import { SilkKiteWordmark } from './SilkKiteLogo.js';

interface TopBarProps {
  workspaces: Workspace[];
  environments: Environment[];
  online: boolean;
  userEmail?: string;
  userDisplayName?: string;
  userRole?: string;
  organisationName?: string;
  onToggleMobileNav?: () => void;
}

export function TopBar({
  workspaces,
  userEmail,
  userDisplayName,
  userRole,
  organisationName,
  onToggleMobileNav,
}: TopBarProps) {
  const queryClient = useQueryClient();
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const {
    themePreference,
    toggleTheme,
    activeWorkspaceId,
    setActiveWorkspaceId,
    executionMode,
    setExecutionMode,
    sidebarSearch,
    setSidebarSearch,
    setAuthModalOpen,
    setProfileModalOpen,
    setAdminModalOpen,
    setWorkspaceModalOpen,
    sessionToken,
  } = useAppStore();
  const isSignedIn = Boolean(sessionToken);

  const createWsMutation = useMutation({
    mutationFn: (name: string) => postpeckerApi.createWorkspace({ name, visibility: 'team' }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      setActiveWorkspaceId(created.id);
    },
    onError: (err) => {
      void uiAlert(err instanceof Error ? err.message : 'Failed to create workspace', 'Create Workspace Failed');
    },
  });

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-3 text-xs">
      <div className="flex items-center gap-2.5">
        {onToggleMobileNav ? (
          <button
            type="button"
            aria-label="Toggle workspace navigation"
            onClick={onToggleMobileNav}
            className="rounded-lg p-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)] md:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
        ) : null}
        <button
          type="button"
          title="Visit SilkKite Website (/)"
          onClick={() => {
            window.history.pushState(null, '', '/');
            window.dispatchEvent(new PopStateEvent('popstate'));
            useAppStore.getState().setInfoPage(null);
          }}
          className="flex items-center gap-1.5 rounded-lg px-1 py-0.5 transition-colors hover:bg-[var(--pp-surface-elevated)]"
        >
          <SilkKiteWordmark size={24} textClassName="hidden text-sm sm:inline text-[var(--pp-text)]" />
        </button>

        <select
          aria-label="Workspace selector"
          value={activeWorkspaceId}
          onChange={(e) => setActiveWorkspaceId(e.target.value)}
          className="rounded border border-transparent bg-transparent px-1.5 py-1 text-xs font-medium text-[var(--pp-text)] hover:border-[var(--pp-border)] hover:bg-[var(--pp-surface-elevated)]"
        >
          {workspaces.map((ws) => (
            <option key={ws.id} value={ws.id}>
              {ws.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          title="New Workspace"
          onClick={async () => {
            const name = await uiPrompt('New Workspace', { placeholder: 'Workspace name' });
            if (name?.trim()) createWsMutation.mutate(name.trim());
          }}
          className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setAdminModalOpen(true)}
          className="hidden items-center gap-1 rounded px-2 py-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)] md:inline-flex"
        >
          <Users className="h-3.5 w-3.5" />
          <span>{organisationName ?? 'Team'}</span>
        </button>
      </div>

      <div className="flex max-w-md flex-1 items-center">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pp-text-muted)]" />
          <input
            ref={searchInputRef}
            type="search"
            aria-label="Search SilkKite"
            placeholder="Search SilkKite"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] py-1 pl-8 pr-12 text-xs text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] focus:border-[var(--pp-accent)] focus:outline-none"
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded border border-[var(--pp-border)] px-1 text-[10px] text-[var(--pp-text-muted)]">
            Ctrl K
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setAdminModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--sk-brand)] px-2.5 py-1 text-xs font-medium text-[var(--pp-accent-contrast)] transition-colors hover:bg-[var(--sk-brand-hover)]"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Invite
        </button>

        <select
          aria-label="Execution mode selector"
          value={executionMode}
          onChange={(e) => setExecutionMode(e.target.value as 'backend-runner' | 'browser-direct')}
          className="hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface-elevated)] px-2 py-1 text-xs text-[var(--pp-text)] lg:block"
        >
          <option value="backend-runner">Backend Runner</option>
          <option value="browser-direct">Browser Direct (CORS)</option>
        </select>

        <button
          type="button"
          aria-label={`Theme: ${themePreference}. Click to switch theme`}
          onClick={toggleTheme}
          title={`Theme: ${themePreference} (Light / Dark / System)`}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
        >
          {themePreference === 'light' ? (
            <SunIcon />
          ) : themePreference === 'dark' ? (
            <Moon className="h-4 w-4" />
          ) : (
            <Monitor className="h-4 w-4" />
          )}
          <span className="hidden text-[11px] capitalize xl:inline">{themePreference}</span>
        </button>

        {isSignedIn ? (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setProfileModalOpen(true)}
            title="View User Profile"
          >
            <User className="h-3.5 w-3.5" />
            {userDisplayName || userEmail?.split('@')[0] || 'Profile'}
            {userRole ? ` (${userRole})` : ''}
          </Button>
        ) : (
          <div className="flex items-center gap-1.5">
            <Button size="sm" variant="secondary" onClick={() => setAuthModalOpen(true, 'login')}>
              Sign In
            </Button>
            <Button size="sm" variant="primary" onClick={() => setAuthModalOpen(true, 'register')}>
              Sign Up
            </Button>
          </div>
        )}

        <button
          type="button"
          title="Workspace Settings"
          onClick={() => setWorkspaceModalOpen(true)}
          className="rounded p-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

function SunIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

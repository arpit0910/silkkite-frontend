import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Environment, Workspace } from '../contracts/index.js';
import { Button } from '../ui/index.js';
import { Menu, Monitor, Moon, Plus, Search, Settings, SlidersHorizontal, User, UserPlus, Users } from 'lucide-react';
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
  preferencesSyncError?: boolean;
  onRetryPreferencesSync?: () => void;
  onOpenCommandPalette?: () => void;
  onToggleMobileNav?: () => void;
}

export function TopBar({
  workspaces,
  userEmail,
  userDisplayName,
  userRole,
  organisationName,
  onToggleMobileNav,
  onOpenCommandPalette,
  preferencesSyncError,
  onRetryPreferencesSync,
}: TopBarProps) {
  const queryClient = useQueryClient();

  const {
    themePreference,
    setTheme,
    density,
    setDensity,
    sidebarPosition,
    setSidebarPosition,
    responseLayout,
    setResponseLayout,
    sidebarPendingPreferences,
    toggleTheme,
    activeWorkspaceId,
    setActiveWorkspaceId,
    executionMode,
    setExecutionMode,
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
    <header className="workspace-topbar flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-3 text-xs">
      <div className="flex min-w-0 items-center gap-1 sm:gap-2.5">
        {onToggleMobileNav ? (
          <button
            type="button"
            aria-label="Toggle workspace navigation"
            onClick={onToggleMobileNav}
            className="rounded-lg p-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-muted)] hover:text-[var(--pp-text)] md:hidden"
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
          className="flex items-center gap-1.5 rounded-lg px-1 py-0.5 transition-colors hover:bg-[var(--pp-muted)]"
        >
          <SilkKiteWordmark size={24} textClassName="hidden text-sm sm:inline text-[var(--pp-text)]" />
        </button>

        <select
          aria-label="Workspace selector"
          value={activeWorkspaceId}
          onChange={(e) => setActiveWorkspaceId(e.target.value)}
          className="max-w-24 rounded border border-transparent bg-transparent sm:max-w-40 xl:max-w-56 px-1.5 py-1 text-xs font-medium text-[var(--pp-text)] hover:border-[var(--pp-border)] hover:bg-[var(--pp-muted)]"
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
          className="hidden rounded p-1 text-[var(--pp-text-muted)] sm:block hover:bg-[var(--pp-muted)] hover:text-[var(--pp-text)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setAdminModalOpen(true)}
          className="hidden items-center gap-1 rounded px-2 py-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-muted)] hover:text-[var(--pp-text)] md:inline-flex"
        >
          <Users className="h-3.5 w-3.5" />
          <span className="max-w-32 truncate">{organisationName ?? 'Team'}</span>
        </button>
      </div>

      <div className="workspace-search hidden min-w-0 max-w-md flex-1 items-center md:flex">
        <div className="relative w-full">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--pp-text-muted)]" />
          <button aria-label="Search requests or actions" type="button" onClick={onOpenCommandPalette} className="flex w-full items-center justify-between gap-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] py-2 pl-8 pr-3 text-left text-xs text-[var(--pp-text-muted)]"><span>Search requests or actions</span><kbd>Ctrl K</kbd></button>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={() => setAdminModalOpen(true)}
          aria-label="Invite team members"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--pp-border)] px-2.5 py-1 text-xs font-medium text-[var(--pp-text)] transition-colors hover:bg-[var(--pp-muted)]"
        >
          <UserPlus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Invite</span>
        </button>

        <select
          aria-label="Execution mode selector"
          value={executionMode}
          onChange={(e) => setExecutionMode(e.target.value as 'backend-runner' | 'browser-direct' | 'local-agent')}
          className="hidden rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface-elevated)] px-2 py-1 text-xs text-[var(--pp-text)] lg:block"
        >
          <option value="backend-runner">Backend Runner</option>
          <option value="browser-direct">Browser Direct</option>
          <option value="local-agent">Local Agent</option>
        </select>

        <details data-popup className="appearance-menu relative">
          <summary aria-label="Appearance preferences" className="flex cursor-pointer list-none items-center gap-1 rounded p-2 text-[var(--pp-text-muted)] hover:bg-[var(--pp-muted)]">
            <SlidersHorizontal className="h-4 w-4" /><span className="hidden xl:inline">Appearance</span>
            {preferencesSyncError ? <span className="text-[var(--pp-danger)]">Sync paused</span> : null}
          </summary>
          <div className="fixed top-12 right-2 md:absolute md:right-0 md:top-full z-50 mt-2 max-h-[calc(100dvh-4rem)] w-64 space-y-3 overflow-y-auto rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-4 shadow-xl">
            <p className="font-semibold">Personal appearance</p>
            <label className="block space-y-1"><span>Theme</span><select aria-label="Appearance theme" value={themePreference} onChange={e => setTheme(e.target.value as typeof themePreference)} className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-2"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
            <label className="block space-y-1"><span>Density</span><select aria-label="Workspace density" value={density} onChange={e => setDensity(e.target.value as typeof density)} className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-2"><option value="compact">Compact</option><option value="comfortable">Comfortable</option></select></label>
            <label className="block space-y-1"><span>Sidebar position</span><select aria-label="Sidebar position" value={sidebarPosition} onChange={e => setSidebarPosition(e.target.value as typeof sidebarPosition)} className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-2"><option value="left">Left</option><option value="right">Right</option></select></label>
            <label className="block space-y-1">
              <span>Response position</span>
              <select value={responseLayout === 'right' ? 'right' : 'stacked'}
                onChange={e => setResponseLayout(e.target.value === 'right' ? 'right' : 'stacked')}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-2">
                <option value="stacked">Bottom</option>
                <option value="right">Right</option>
              </select>
            </label>
            <div role="status" className="border-t border-[var(--pp-border)] pt-2">
              {preferencesSyncError ? <><p className="text-[var(--pp-danger)]">Couldn’t sync appearance settings.</p><button type="button" onClick={onRetryPreferencesSync} className="mt-1 underline">Retry sync</button></> : <span className="text-[var(--pp-text-muted)]">{!isSignedIn ? 'Saved on this device' : Object.keys(sidebarPendingPreferences).length ? 'Changes pending' : 'Preferences synced'}</span>}
            </div>
          </div>
        </details>
        <button
          type="button"
          aria-label={`Theme: ${themePreference}. Click to switch theme`}
          onClick={toggleTheme}
          title={`Theme: ${themePreference} (Light / Dark / System)`}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-muted)] hover:text-[var(--pp-text)]"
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
            aria-label="View User Profile" title="View User Profile"
          >
            <User className="h-3.5 w-3.5" />
            <span className="hidden max-w-40 truncate lg:inline">{userDisplayName || userEmail?.split('@')[0] || 'Profile'}{userRole ? ` (${userRole})` : ''}</span>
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
          className="rounded p-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-muted)] hover:text-[var(--pp-text)]"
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

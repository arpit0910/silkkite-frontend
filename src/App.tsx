import { DeveloperTools } from './components/DeveloperTools.js';
import { MonitoringDashboard } from './components/MonitoringDashboard.js';
import { useSidebarPreferencesSync } from './store/useSidebarPreferencesSync.js';
import { DraftRecoveryPanel } from './components/DraftRecoveryPanel.js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import { Activity, Braces, House, Clock, FileCode2, FolderKanban, Globe, Layers, Mail, Server, Sparkles, Terminal, Webhook, Workflow } from 'lucide-react';
import { StatusState } from './ui/index.js';
import { ApiClientError, getSessionToken, postpeckerApi } from './api/client.js';
import { recoverWorkspaceConnection } from './api/connection-recovery.js';
import { flushOfflineQueue, loadOfflineQueue } from './api/offlineQueue.js';
import { readEmailAction } from './api/email-action.js';
import { AuthModal } from './components/AuthModal.js';
import { CollectionModal } from './components/CollectionModal.js';
import { CommandPalette } from './components/CommandPalette.js';
import { ConflictModal } from './components/ConflictModal.js';
import { ConsoleDrawer } from './components/ConsoleDrawer.js';
import { CookieModal } from './components/CookieModal.js';
import { DialogModal } from './components/DialogModal.js';
import { DocsPortal } from './components/DocsPortal.js';
import { FolderModal } from './components/FolderModal.js';
import { GlobalVarsModal } from './components/GlobalVarsModal.js';
import { InfoPages, type InfoPageKind } from './components/InfoPages.js';
import { LandingPage, WebsiteChrome } from './components/LandingPage.js';
import { ProfileModal } from './components/ProfileModal.js';
import { RequestEditor } from './components/RequestEditor.js';
import { ResponseInspector } from './components/ResponseInspector.js';
import { Sidebar } from './components/Sidebar.js';
import { TopBar } from './components/TopBar.js';
import { queryClient } from './api/queryClient.js';
import { WorkspaceDashboard } from './components/WorkspaceDashboard.js';
import { EmailSandbox } from './components/EmailSandbox.js';
import { useAppStore } from './store/useAppStore.js';

const AdminModal = lazy(() => import('./components/AdminModal.js').then(module => ({ default: module.AdminModal })));
const ImportModal = lazy(() => import('./components/ImportModal.js').then(module => ({ default: module.ImportModal })));
const WorkspaceModal = lazy(() => import('./components/WorkspaceModal.js').then(module => ({ default: module.WorkspaceModal })));
const RunnerModal = lazy(() => import('./components/RunnerModal.js').then(module => ({ default: module.RunnerModal })));
const FlowsModal = lazy(() => import('./components/FlowsModal.js').then(module => ({ default: module.FlowsModal })));
const SpecDesignerModal = lazy(() => import('./components/SpecDesignerModal.js').then(module => ({ default: module.SpecDesignerModal })));

const AiAssistModal = lazy(() => import('./components/AiAssistModal.js').then(module => ({ default: module.AiAssistModal })));
const CatalogModal = lazy(() => import('./components/CatalogAndWebhooksModal.js').then(module => ({ default: module.CatalogModal })));
const WebhookModal = lazy(() => import('./components/CatalogAndWebhooksModal.js').then(module => ({ default: module.WebhookModal })));

function defaultResponseHeight() { return Math.max(260, Math.min(440, Math.round(window.innerHeight * 0.44))); }

function WorkspaceShell() {
  const [toolInput, setToolInput] = useState({ owner: '', value: '', version: 0 });
  const [monitorCollection, setMonitorCollection] = useState({ owner: '', id: '', version: 0 });
  useEffect(() => { const open = (event: Event) => { const state = useAppStore.getState(); setToolInput(current => ({ owner: `${state.sessionToken}:${state.activeWorkspaceId}`, value: (event as CustomEvent<string>).detail, version: current.version + 1 })); state.setSidebarTab('tools'); }; window.addEventListener('silkkite:json-tool', open); return () => window.removeEventListener('silkkite:json-tool', open); }, []);
  useEffect(() => { const open = (event: Event) => { const state = useAppStore.getState(); setMonitorCollection(current => ({ owner: `${state.sessionToken}:${state.activeWorkspaceId}`, id: (event as CustomEvent<string>).detail, version: current.version + 1 })); state.setSidebarTab('monitors'); }; window.addEventListener('silkkite:monitor-collection', open); return () => window.removeEventListener('silkkite:monitor-collection', open); }, []);
  const [emailAction, setEmailAction] = useState(() => readEmailAction(window.location.hash));
  const rqClient = useQueryClient();
  const {
    activeWorkspaceId,
    setActiveWorkspaceId,
    openTabs,
    sidebarTab,
    sidebarPosition,
    density,
    activeTabId,
    activeCollectionTabId,
    setSidebarTab,
    setAdminModalOpen,
    adminModalOpen,
    importModalOpen,
    workspaceModalOpen,
    setAuthModalOpen,
    infoPage,
    setInfoPage,
    executionMode,
    sessionToken,
    consoleOpen,
    setConsoleOpen,
    consoleEntries,
    sessionRevokedMessage,
    setSessionRevokedMessage,
  } = useAppStore();
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [pathname, setPathname] = useState(
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [flowsOpen, setFlowsOpen] = useState(false);
  const [specsOpen, setSpecsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [webhooksOpen, setWebhooksOpen] = useState(false);
  const syncSocketRef = useRef<Socket | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('sk_sidebar_width'));
      return Number.isFinite(saved) && saved >= 180 && saved <= 560 ? saved : 248;
    } catch {
      return 248;
    }
  });
  const [responseHeight, setResponseHeight] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('sk_response_height'));
      return Number.isFinite(saved) && saved >= 140 && saved <= 640 ? saved : defaultResponseHeight();
    } catch {
      return defaultResponseHeight();
    }
  });

  const startSidebarResize = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const startX = e.clientX;
    const startWidth = sidebarWidth;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.max(180, Math.min(560, startWidth + (moveEvent.clientX - startX) * (sidebarPosition === 'right' ? -1 : 1)));
      setSidebarWidth(next);
      try {
        localStorage.setItem('sk_sidebar_width', String(next));
      } catch {
        // ignore storage errors
      }
    };
    const onUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
  };

  const startResponseResize = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const startY = e.clientY;
    const workspace = e.currentTarget.parentElement!;
    const startHeight = workspace.querySelector('.response-inspector')!.getBoundingClientRect().height;
    const maxHeight = Math.max(140, workspace.clientHeight - 186);
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.max(140, Math.min(maxHeight, startHeight + (startY - moveEvent.clientY)));
      setResponseHeight(next);
      try {
        localStorage.setItem('sk_response_height', String(next));
      } catch {
        // ignore storage errors
      }
    };
    const onUp = () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
  };
  const [catalogOpen, setCatalogOpen] = useState(false);

  useEffect(() => {
    const dismiss = (event: PointerEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
      document.querySelectorAll<HTMLDetailsElement>('details[data-popup][open]').forEach(popup => {
        if (event instanceof KeyboardEvent || !popup.contains(event.target as Node)) popup.open = false;
      });
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('keydown', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('keydown', dismiss, true);
    };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const auth = params.get('auth');
    if (readEmailAction(window.location.hash)) {
      setAuthModalOpen(true, 'login');
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
    if (!getSessionToken() && (auth === 'register' || auth === 'login')) setAuthModalOpen(true, auth);
    if (auth) {
      params.delete('auth');
      window.history.replaceState(null, '', `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`);
    }
  }, [setAuthModalOpen]);

  useEffect(() => {
    if (emailAction?.kind === 'invite' && sessionToken) {
      setAuthModalOpen(false);
      setAdminModalOpen(true);
    }
  }, [emailAction, sessionToken, setAuthModalOpen, setAdminModalOpen]);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((o) => !o);
      }
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const navigateTo = (path: string) => {
    if (['/', '/features', '/help', '/faq'].includes(path)) {
      window.location.assign(path);
      return;
    }
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState(null, '', path);
      setPathname(path);
    }
    setInfoPage(null);
  };

  const docsToken = pathname.startsWith('/docs/') ? pathname.slice('/docs/'.length).replace(/\/+$/, '') : '';
  const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const websiteInfoPage: InfoPageKind | null =
    normalizedPath === '/features'
      ? 'features'
      : normalizedPath === '/help'
        ? 'help'
        : normalizedPath === '/faq'
          ? 'faq'
          : null;
  const isPlatformRoute = normalizedPath === '/home';

  useEffect(() => {
    const hasDirty = openTabs.some((t) => t.dirty);
    if (!hasDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [openTabs]);

  useEffect(() => {
    const onRevoked = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      useAppStore.getState().setAuthToken(null);
      setSessionRevokedMessage(detail || 'Signed in on another device. This session was signed out.');
      setAuthModalOpen(true, 'login');
      rqClient.invalidateQueries();
    };
    window.addEventListener('pp:session-revoked', onRevoked);
    return () => window.removeEventListener('pp:session-revoked', onRevoked);
  }, [rqClient, setAuthModalOpen, setSessionRevokedMessage]);

  useEffect(() => {
    const onOnline = () => {
      setBrowserOnline(true);
      const token = getSessionToken();
      if (token) void recoverWorkspaceConnection(rqClient, token, activeWorkspaceId);
      if (activeWorkspaceId) {
        void flushOfflineQueue(activeWorkspaceId, postpeckerApi.pushSync).then((res) => {
          if (res.flushed > 0) {
            rqClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
          }
        });
      }
    };
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [activeWorkspaceId, rqClient]);

  const isSignedIn = Boolean(sessionToken);

  const meQuery = useQuery({
    queryKey: ['me', sessionToken],
    queryFn: postpeckerApi.me,
    enabled: isSignedIn,
  });

  const { sidebarSyncError, retrySidebarSync } = useSidebarPreferencesSync(meQuery.data?.user.userId, sessionToken);

  useEffect(() => {
    useAppStore.getState().setUserRole(meQuery.data?.user.role ?? null);
  }, [meQuery.data?.user.role]);

  const workspacesQuery = useQuery({
    queryKey: ['workspaces', sessionToken],
    queryFn: async () => {
      const res = await postpeckerApi.listWorkspaces();
      return res;
    },
    enabled: isSignedIn,
  });

  const workspaces = workspacesQuery.data?.items ?? [];
  const hasValidWorkspace = workspaces.some((w) => w.id === activeWorkspaceId);

  useEffect(() => {
    if (workspaces.length > 0 && !hasValidWorkspace) {
      setActiveWorkspaceId(workspaces[0]!.id);
    }
  }, [workspaces, hasValidWorkspace, setActiveWorkspaceId]);

  const treeQuery = useQuery({
    queryKey: ['workspace-tree', activeWorkspaceId, sessionToken],
    queryFn: async () => {
      const res = await postpeckerApi.listWorkspaceTree(activeWorkspaceId);
      return res;
    },
    enabled: isSignedIn && hasValidWorkspace,
  });

  const envQuery = useQuery({
    queryKey: ['environments', activeWorkspaceId, sessionToken],
    queryFn: async () => {
      const res = await postpeckerApi.listEnvironments(activeWorkspaceId);
      return res;
    },
    enabled: isSignedIn && hasValidWorkspace,
  });

  const historyQuery = useQuery({
    queryKey: ['history', activeWorkspaceId, sessionToken],
    queryFn: () => postpeckerApi.listHistory(activeWorkspaceId),
    enabled: isSignedIn && hasValidWorkspace,
  });

  const isPermissionDenied =
    (meQuery.error instanceof ApiClientError && meQuery.error.status === 403) ||
    (workspacesQuery.error instanceof ApiClientError && workspacesQuery.error.status === 403);
  const showLanding = !infoPage && !websiteInfoPage && !isPermissionDenied && !isPlatformRoute;

  const backendReachable = browserOnline && !meQuery.isError;
  const organisationId = meQuery.data?.user.organisationId ?? 'org-default';

  useEffect(() => {
    if (!activeWorkspaceId || !sessionToken) return;
    const apiBase = import.meta.env.VITE_API_BASE_URL || '';
    const origin = apiBase.startsWith('http') ? new URL(apiBase).origin : window.location.origin;
    const socket = io(`${origin}/sync`, {
      auth: { token: sessionToken },
      transports: ['websocket', 'polling'],
    });
    syncSocketRef.current = socket;
    socket.on('connect', () => {
      socket.emit('sync:subscribe', { workspaceId: activeWorkspaceId });
      void recoverWorkspaceConnection(rqClient, sessionToken, activeWorkspaceId);
      void rqClient.invalidateQueries({ queryKey: ['email-inboxes', activeWorkspaceId] });
      void rqClient.invalidateQueries({ queryKey: ['email-messages'] });
      void rqClient.invalidateQueries({ queryKey: ['email-inbox-settings'] });
      socket.emit('presence:focus', {
        workspaceId: activeWorkspaceId,
        requestId: useAppStore.getState().activeTabId,
      });
    });
    socket.on('sync:hint', () => {
      rqClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
    });
    socket.on('email:inbox-update', (payload: { inboxId?: string }) => {
      rqClient.invalidateQueries({ queryKey: ['email-inboxes'] });
      if (payload.inboxId) {
        void rqClient.invalidateQueries({ queryKey: ['email-messages', payload.inboxId] });
        void rqClient.invalidateQueries({ queryKey: ['email-inbox-settings', payload.inboxId] });
        void rqClient.invalidateQueries({ queryKey: ['email-message', payload.inboxId] });
      }
    });
    socket.on('presence:state', (payload: { members?: Array<{ socketId: string; userId: string; email: string; displayName: string; requestId: string | null }> }) => {
      useAppStore.getState().setPresenceMembers(payload.members ?? []);
    });
    return () => {
      syncSocketRef.current = null;
      socket.disconnect();
    };
  }, [activeWorkspaceId, rqClient, sessionToken]);

  const activeTabIdForPresence = useAppStore((s) => s.activeTabId);
  useEffect(() => {
    const sock = syncSocketRef.current;
    if (!sock || !sock.connected || !activeWorkspaceId) return;
    sock.emit('presence:focus', {
      workspaceId: activeWorkspaceId,
      requestId: activeTabIdForPresence,
    });
  }, [activeWorkspaceId, activeTabIdForPresence]);

  if (docsToken) {
    return <DocsPortal token={docsToken} onBack={() => navigateTo('/')} />;
  }

  if (websiteInfoPage) {
    return (
      <>
        <WebsiteChrome
          activePath={`/${websiteInfoPage}`}
          isSignedIn={isSignedIn}
          onNavigate={navigateTo}
          onOpenWorkspace={() => navigateTo('/home')}
          onSignIn={() => {
            navigateTo('/home');
            setAuthModalOpen(true, 'login');
          }}
          onSignUp={() => {
            navigateTo('/home');
            setAuthModalOpen(true, 'register');
          }}
        >
          <InfoPages
            page={websiteInfoPage}
            variant="website"
            onNavigate={(page) => navigateTo(`/${page}`)}
            onClose={() => navigateTo('/')}
          />
        </WebsiteChrome>
        <AuthModal emailAction={emailAction} onEmailActionConsumed={() => setEmailAction(null)} />
      </>
    );
  }

  return (
    <div data-density={density} className="workspace-shell flex h-screen flex-col bg-[var(--pp-bg)] text-[var(--pp-text)]">
      {!showLanding ? (
        <TopBar
          workspaces={workspaces}
          environments={envQuery.data?.items ?? []}
          online={backendReachable}
          userEmail={meQuery.data?.user.email}
          userDisplayName={meQuery.data?.user.displayName}
          userRole={meQuery.data?.user.role}
          organisationName={meQuery.data?.organisation?.name}
          onOpenCommandPalette={() => setCommandOpen(true)}
          preferencesSyncError={sidebarSyncError}
          onRetryPreferencesSync={retrySidebarSync}
          onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
        />
      ) : null}

      {!browserOnline && !showLanding ? (
        <div className="p-4">
          <StatusState
            kind="offline"
            title="You are offline"
            description="Reconnect to refresh workspace data and sync queued changes. Unsaved drafts are kept on this device when browser storage is available. Save to sync them after reconnecting."
          />
        </div>
      ) : null}

      {isSignedIn && !isPermissionDenied && (meQuery.isError || workspacesQuery.isError) ? <div className="p-3"><StatusState kind="error" title="Workspace connection interrupted" description={(meQuery.error ?? workspacesQuery.error)?.message ?? 'Could not load your workspace. Your local drafts remain available.'} action={<button type="button" className="rounded border border-[var(--pp-border)] px-3 py-2 text-sm" onClick={() => { void meQuery.refetch(); void workspacesQuery.refetch(); void treeQuery.refetch(); }}>Retry workspace connection</button>} /></div> : null}

      {!showLanding ? <DraftRecoveryPanel /> : null}

      {infoPage ? (
        <InfoPages page={infoPage} onNavigate={setInfoPage} onClose={() => setInfoPage(null)} />
      ) : isPermissionDenied ? (
        <div className="flex flex-1 items-center justify-center p-8">
          <StatusState
            kind="permission_denied"
            title="Permission denied"
            description="Your account does not have membership access to this organisation or workspace."
            action={<div className="flex flex-wrap justify-center gap-2"><button type="button" className="rounded border border-[var(--pp-border)] px-3 py-2 text-sm" onClick={() => { void meQuery.refetch(); void workspacesQuery.refetch(); }}>Check access again</button><button type="button" className="rounded border border-[var(--pp-border)] px-3 py-2 text-sm" onClick={() => { useAppStore.getState().setAuthToken(null); setAuthModalOpen(true, 'login'); }}>Switch account</button></div>}
          />
        </div>
      ) : showLanding ? (
        <LandingPage
          isSignedIn={isSignedIn}
          onNavigate={navigateTo}
          onOpenWorkspace={() => navigateTo('/home')}
          onSignIn={() => {
            navigateTo('/home');
            setAuthModalOpen(true, 'login');
          }}
          onSignUp={() => {
            navigateTo('/home');
            setAuthModalOpen(true, 'register');
          }}
          onOpenInfo={(page) => navigateTo(`/${page}`)}
        />
      ) : !isSignedIn ? (
        <main className="flex min-h-0 flex-1 items-center justify-center p-6">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-6 text-center shadow-lg">
            <h2 className="text-base font-semibold text-[var(--pp-text)]">
              Sign in to access the API Platform
            </h2>
            <p className="text-xs text-[var(--pp-text-muted)]">
              Please sign in or create an account to view collections, run requests, and manage environments.
            </p>
            <div className="flex justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setAuthModalOpen(true, 'login')}
                className="rounded-md border border-[var(--pp-border)] bg-[var(--pp-surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--pp-text)] hover:opacity-90"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true, 'register')}
                className="rounded-md bg-[var(--pp-accent-strong)] px-3 py-1.5 text-xs font-medium text-[var(--pp-accent-contrast)] hover:opacity-90"
              >
                Sign Up
              </button>
            </div>
          </div>
        </main>
      ) : !hasValidWorkspace ? (
        <main className="flex min-h-0 flex-1 items-center justify-center p-6">
          {workspacesQuery.isError ? null : workspacesQuery.isPending ? <StatusState kind="loading" title="Loading your workspaces…" /> : <StatusState kind="empty" title="No workspace available" description="Create a workspace from the workspace menu, or ask your team administrator for access." action={<button type="button" className="rounded border border-[var(--pp-border)] px-3 py-2 text-sm" onClick={() => void workspacesQuery.refetch()}>Refresh workspaces</button>} />}
        </main>
      ) : (
        <main className={`relative flex min-h-0 flex-1 overflow-hidden ${sidebarPosition === 'right' ? 'flex-row-reverse' : ''}`}>
          {mobileNavOpen ? (
            <div
              role="presentation"
              onClick={() => setMobileNavOpen(false)}
              className="fixed inset-0 z-30 bg-black/50 md:hidden"
            />
          ) : null}
          <div
            className={`${
              mobileNavOpen
                ? `fixed inset-y-12 ${sidebarPosition === 'right' ? 'right-0' : 'left-0'} z-40 flex bg-[var(--pp-surface)] shadow-2xl`
                : 'hidden md:flex'
            } min-h-0 shrink-0 ${sidebarPosition === 'right' ? 'flex-row-reverse' : ''}`}
          >
            <nav
              aria-label="Primary sections"
              className={`flex w-16 shrink-0 flex-col items-center gap-1 ${sidebarPosition === 'right' ? 'border-l' : 'border-r'} border-[var(--pp-border)] bg-[var(--pp-surface)] py-2`}
            >
              {([
                ['overview', 'Home', House, 'text-[var(--pp-text-muted)]', 'Workspace overview & recent activity'],
                ['collections', 'Collections', FolderKanban, 'text-[var(--pp-text-muted)]', 'Collections, folders & requests'],
                ['environments', 'Envs', Layers, 'text-[var(--pp-text-muted)]', 'Environment variables & secrets'],
                ['history', 'History', Clock, 'text-[var(--pp-text-muted)]', 'Past request runs & diffs'],
                ['tools', 'Tools', Braces, 'text-[var(--pp-text-muted)]', 'JSON and SQL formatters'],
                ['monitors', 'Monitors', Activity, 'text-[var(--pp-text-muted)]', 'Scheduled health checks & uptime'],
                ['emails', 'Email', Mail, 'text-[var(--pp-text-muted)]', 'SMTP email testing sandbox'],
                ['mocks', 'Mocks', Server, 'text-[var(--pp-text-muted)]', 'Mock server routes & logs'],
              ] as const).map(([key, label, Icon, colorClass, tooltip]) => (
                <button
                  key={key}
                  type="button"
                  title={tooltip}
                  onClick={() => { setSidebarTab(key); setMobileNavOpen(!['overview', 'tools', 'monitors', 'emails'].includes(key) && window.matchMedia('(max-width: 767px)').matches); }}
                  className={`flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium transition-colors ${sidebarTab === key
                    ? 'bg-[var(--sk-selected)] text-[var(--sk-brand)]'
                    : 'text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]/60 hover:text-[var(--pp-text)]'
                    }`}
                >
                  <Icon className={`h-4 w-4 ${sidebarTab === key ? 'text-[var(--sk-brand)]' : colorClass}`} />
                  <span>{label}</span>
                </button>
              ))}
              <div className="my-1 w-8 border-t border-[var(--pp-border)]" />
              <button
                type="button"
                title="Feature Tests & API Flows"
                onClick={() => {
                  setMobileNavOpen(false);
                  setFlowsOpen(true);
                }}
                className="flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium text-[var(--pp-text-muted)] transition-colors hover:bg-[var(--pp-surface-elevated)]/60 hover:text-[var(--pp-text)]"
              >
                <Workflow className="h-4 w-4 text-[var(--pp-text-muted)]" />
                <span>Tests</span>
              </button>
              <button
                type="button"
                title="OpenAPI Spec Designer"
                onClick={() => {
                  setMobileNavOpen(false);
                  setSpecsOpen(true);
                }}
                className="flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium text-[var(--pp-text-muted)] transition-colors hover:bg-[var(--pp-surface-elevated)]/60 hover:text-[var(--pp-text)]"
              >
                <FileCode2 className="h-4 w-4 text-[var(--pp-text-muted)]" />
                <span>Specs</span>
              </button>
              <button
                type="button"
                title="SilkKite AI Assistant"
                onClick={() => {
                  setMobileNavOpen(false);
                  setAiOpen(true);
                }}
                className="flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium text-[var(--pp-text-muted)] transition-colors hover:bg-[var(--pp-surface-elevated)]/60 hover:text-[var(--pp-text)]"
              >
                <Sparkles className="h-4 w-4 text-[var(--pp-text-muted)]" />
                <span>AI</span>
              </button>
              <button
                type="button"
                title="Webhook & Callback Inspector"
                onClick={() => {
                  setMobileNavOpen(false);
                  setWebhooksOpen(true);
                }}
                className="flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium text-[var(--pp-text-muted)] transition-colors hover:bg-[var(--pp-surface-elevated)]/60 hover:text-[var(--pp-text)]"
              >
                <Webhook className="h-4 w-4 text-[var(--pp-text-muted)]" />
                <span>Hooks</span>
              </button>
              <button
                type="button"
                title="Private API Catalog"
                onClick={() => {
                  setMobileNavOpen(false);
                  setCatalogOpen(true);
                }}
                className="flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[11px] font-medium text-[var(--pp-text-muted)] transition-colors hover:bg-[var(--pp-surface-elevated)]/60 hover:text-[var(--pp-text)]"
              >
                <Globe className="h-4 w-4 text-[var(--pp-text-muted)]" />
                <span>Catalog</span>
              </button>
            </nav>
            {!['overview', 'tools', 'monitors', 'emails'].includes(sidebarTab) && <Sidebar
              collections={treeQuery.data?.items ?? []}
              folders={treeQuery.data?.folders ?? []}
              requests={treeQuery.data?.requests ?? []}
              examples={treeQuery.data?.examples ?? []}
              environments={envQuery.data?.items ?? []}
              history={historyQuery.data?.items ?? []}
              workspaceName={workspaces.find((w) => w.id === activeWorkspaceId)?.name ?? 'My Workspace'}
              isLoading={treeQuery.isLoading || workspacesQuery.isLoading}
              error={(treeQuery.error ?? workspacesQuery.error) as Error | null}
              widthPx={sidebarWidth}
            />}
          </div>
          {sidebarTab === 'emails' && <EmailSandbox key={`${sessionToken}:${activeWorkspaceId}`} />}
          {!['overview', 'tools', 'monitors', 'emails'].includes(sidebarTab) && <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar width"
            title="Drag to resize sidebar (double-click to reset)"
            onPointerDown={startSidebarResize}
            onDoubleClick={() => {
              setSidebarWidth(248);
              try {
                localStorage.setItem('sk_sidebar_width', '248');
              } catch {
                // ignore
              }
            }}
            className="relative z-10 hidden w-1.5 touch-none shrink-0 cursor-col-resize bg-[var(--pp-border)] transition-colors hover:bg-[var(--pp-accent)]/40 active:bg-[var(--pp-accent)] md:block"
          />}
          {sidebarTab === 'overview' && <WorkspaceDashboard
            onOpenCatalog={() => setCatalogOpen(true)}
            name={workspaces.find((workspace) => workspace.id === activeWorkspaceId)?.name ?? 'Workspace'}
            collections={treeQuery.data?.items ?? []}
            requests={treeQuery.data?.requests ?? []}
            history={historyQuery.data?.items ?? []}
            loading={treeQuery.isLoading || historyQuery.isLoading || workspacesQuery.isLoading}
            error={(treeQuery.error ?? historyQuery.error ?? workspacesQuery.error) as Error | null}
            onRefresh={() => { void treeQuery.refetch(); void historyQuery.refetch(); }}
          />}
          {sidebarTab === 'tools' && <DeveloperTools key={`${sessionToken}:${activeWorkspaceId}:${toolInput.version}`} initialInput={toolInput.owner === `${sessionToken}:${activeWorkspaceId}` ? toolInput.value : ''} />}
          {sidebarTab === 'monitors' && <MonitoringDashboard key={`${sessionToken}:${activeWorkspaceId}:${monitorCollection.version}`} initialCollectionId={monitorCollection.owner === `${sessionToken}:${activeWorkspaceId}` ? monitorCollection.id : undefined} collections={treeQuery.data?.items ?? []} />}
          <div className={['overview', 'tools', 'monitors', 'emails'].includes(sidebarTab) ? 'hidden' : 'request-workspace flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'}>
            <div className="request-pane flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <RequestEditor
              environments={envQuery.data?.items ?? []}
              collections={treeQuery.data?.items ?? []}
              requests={treeQuery.data?.requests ?? []}
            />
            </div>
            {activeTabId && !activeCollectionTabId && openTabs.some(tab => tab.id === activeTabId && tab.draft.workspaceId === activeWorkspaceId) ? <>
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize response inspector height"
              title="Drag to resize response panel (double-click to reset)"
              onPointerDown={startResponseResize}
              onDoubleClick={() => {
                setResponseHeight(defaultResponseHeight());
                try {
                  localStorage.setItem('sk_response_height', String(defaultResponseHeight()));
                } catch {
                  // ignore
                }
              }}
              className="response-resizer relative z-10 h-1.5 touch-none shrink-0 cursor-row-resize bg-[var(--pp-border)] transition-colors hover:bg-[var(--pp-accent)]/40 active:bg-[var(--pp-accent)]"
            />
            <ResponseInspector heightPx={responseHeight} onDebug={() => setAiOpen(true)} />
            </> : null}
          </div>
        </main>
      )}

      {sessionRevokedMessage ? (
        <div className="flex items-center justify-between border-b border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-800 dark:text-amber-200">
          <span>{sessionRevokedMessage}</span>
          <button
            type="button"
            onClick={() => setSessionRevokedMessage(null)}
            className="ml-4 font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {!showLanding ? (
        <ConsoleDrawer />
      ) : null}

      {!showLanding ? (
        <footer className="flex h-7 shrink-0 items-center justify-between border-t border-[var(--pp-border)] bg-[var(--pp-surface)] px-3 text-[11px] text-[var(--pp-text-muted)]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setConsoleOpen(!consoleOpen)}
              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors hover:bg-[var(--pp-surface-2)] hover:text-[var(--pp-text)] ${
                consoleOpen ? 'font-semibold text-[var(--pp-accent)]' : ''
              }`}
            >
              <Terminal className="h-3 w-3" />
              <span>Console</span>
              {consoleEntries.length > 0 ? <span>({consoleEntries.length})</span> : null}
            </button>
            <span>{backendReachable ? '● Cloud / Local Synced' : '○ Offline (Cached)'}</span>
            {loadOfflineQueue(activeWorkspaceId).length > 0 ? (
              <span className="text-[var(--pp-warning)]">
                Queued: {loadOfflineQueue(activeWorkspaceId).length}
              </span>
            ) : null}
            <span className="hidden sm:inline">Team: {meQuery.data?.organisation?.name ?? organisationId}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden lg:inline">Mode: {executionMode === 'local-agent' ? 'Local Agent' : executionMode === 'backend-runner' ? 'Backend Runner' : 'Browser Direct'}</span>
            <span className="hidden md:inline">SilkKite Web</span>
            <nav aria-label="Footer links" className="hidden sm:flex items-center gap-3 border-l border-[var(--pp-border)] pl-3">
              {(['features', 'help', 'faq'] as const).map((page) => (
                <button
                  key={page}
                  type="button"
                  aria-current={infoPage === page ? 'page' : undefined}
                  onClick={() => navigateTo(`/${page}`)}
                  className={`capitalize transition-colors hover:text-[var(--pp-text)] ${
                    infoPage === page ? 'font-semibold text-[var(--pp-text)] underline underline-offset-2' : ''
                  }`}
                >
                  {page === 'faq' ? 'FAQ' : page}
                </button>
              ))}
            </nav>
          </div>
        </footer>
      ) : null}

      <Suspense fallback={<span role="status" className="p-3 text-xs text-[var(--pp-text-muted)]">Loading import…</span>}>{importModalOpen ? <ImportModal /> : null}</Suspense>
      <CollectionModal collections={treeQuery.data?.items ?? []} requests={treeQuery.data?.requests ?? []} />
      <FolderModal folders={treeQuery.data?.folders ?? []} />
      <GlobalVarsModal />
      <CookieModal />
      <Suspense fallback={<span role="status" className="p-3 text-xs text-[var(--pp-text-muted)]">Loading workspace settings…</span>}>{workspaceModalOpen ? <WorkspaceModal workspaces={workspaces} /> : null}</Suspense>
      <DialogModal />
      <ConflictModal />
      <AuthModal emailAction={emailAction} onEmailActionConsumed={() => setEmailAction(null)} />
      <ProfileModal user={meQuery.data?.user} organisation={meQuery.data?.organisation} />
      <Suspense fallback={<span role="status" className="p-3 text-xs text-[var(--pp-text-muted)]">Loading team settings…</span>}>{adminModalOpen ? <AdminModal key={`${sessionToken}:${organisationId}`} organisationId={organisationId} invitationToken={emailAction?.kind === 'invite' ? emailAction.token : undefined} onInvitationConsumed={() => setEmailAction(null)} /> : null}</Suspense>
      <Suspense fallback={<span role="status" className="p-3 text-xs text-[var(--pp-text-muted)]">Loading workspace tools…</span>}>
        <RunnerModal
          collections={treeQuery.data?.items ?? []}
          requests={treeQuery.data?.requests ?? []}
          environments={envQuery.data?.items ?? []}
        />
        <FlowsModal
          open={flowsOpen}
          onClose={() => setFlowsOpen(false)}
          requests={treeQuery.data?.requests ?? []}
          environments={envQuery.data?.items ?? []}
        />
      </Suspense>
      <Suspense fallback={<span role="status" className="p-3 text-xs text-[var(--pp-text-muted)]">Loading workspace tools…</span>}>
      <WebhookModal open={webhooksOpen} onClose={() => setWebhooksOpen(false)} />
      <CatalogModal open={catalogOpen} onClose={() => setCatalogOpen(false)} />
      <AiAssistModal open={aiOpen} onClose={() => setAiOpen(false)} />
      </Suspense>
      <Suspense fallback={<span role="status" className="p-3 text-xs text-[var(--pp-text-muted)]">Loading API designer…</span>}>
        <SpecDesignerModal
          open={specsOpen}
          workspaceId={activeWorkspaceId}
          onClose={() => setSpecsOpen(false)}
          onCollectionSynced={() => {
            rqClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
          }}
        />
      </Suspense>
      <CommandPalette
        collections={treeQuery.data?.items ?? []}
        requests={treeQuery.data?.requests ?? []}
        environments={envQuery.data?.items ?? []}
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenFlows={() => setFlowsOpen(true)}
        onOpenWebhooks={() => setWebhooksOpen(true)}
        onOpenCatalog={() => setCatalogOpen(true)}
      />
    </div>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WorkspaceShell />
    </QueryClientProvider>
  );
}

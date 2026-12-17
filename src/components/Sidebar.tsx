import { FeatureDialog } from './FeatureDialog.js';
import { MonitorDetails } from './MonitorDetails.js';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Collection, Environment, Folder, RequestDefinition, RunResult } from '../contracts/index.js';
import { Badge, Button, StatusState, methodTone } from '../ui/index.js';
import { ArrowRightLeft, Bookmark, ChevronDown, ChevronRight, Copy, Download, Folder as FolderIcon, FolderKanban, FolderOpen, FolderPlus, GitMerge, Layers, Link2, MoreHorizontal, Pencil, Play, Plus, SlidersHorizontal, Trash2, Upload, X } from 'lucide-react';
import { postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';
import { uiAlert, uiConfirm, uiConfirmWithTypedName, uiPrompt } from './DialogModal.js';

export function parseBulkVariablesInput(raw: string): Array<{ key: string; value: string }> {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('JSON must be an object of key/value pairs');
    }
    return Object.entries(parsed)
      .filter(([k]) => k.trim().length > 0)
      .map(([k, v]) => ({ key: k.trim(), value: v === null || v === undefined ? '' : String(v) }));
  }

  const out: Array<{ key: string; value: string }> = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('export ')) line = line.slice('export '.length).trim();
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    if (key) out.push({ key, value });
  }
  return out;
}

interface SavedExampleItem {
  id: string;
  workspaceId: string;
  requestId: string;
  name: string;
  statusCode: number;
  statusText?: string;
  headers?: Array<{ id?: string; key?: string; name?: string; value: string; enabled?: boolean }>;
  body?: string | null;
  bodyText?: string | null;
}

interface SidebarProps {
  collections: Collection[];
  folders: Folder[];
  requests: RequestDefinition[];
  examples?: SavedExampleItem[];
  environments: Environment[];
  history: RunResult[];
  workspaceName?: string;
  isLoading: boolean;
  error: Error | null;
  widthPx?: number;
}

export function Sidebar({
  collections,
  folders,
  requests,
  examples = [],
  environments,
  history,
  workspaceName = 'My Workspace',
  isLoading,
  error,
  widthPx,
}: SidebarProps) {
  const queryClient = useQueryClient();
  const {
    activeWorkspaceId,
    sidebarTab,
    sidebarSearch,
    sidebarPosition,
    sidebarExpandedByWorkspace,
    setSidebarExpanded,
    setSidebarSearch,
    setImportModalOpen,
    setRunnerCollectionId,
    setEditingFolderId,
    setGlobalModalOpen,
    openRequestTab,
    openCollectionTab,
    closeTab,
    activeTabId,
    activeEnvironmentId,
    setActiveEnvironmentId,
    setResponse,
    setAuthModalOpen,
    sessionToken,
    userRole,
  } = useAppStore();
  const isSignedIn = Boolean(sessionToken);
  const canEditWorkspace = ['OWNER', 'ADMIN', 'EDITOR'].includes(userRole ?? '');
  const expanded = sidebarExpandedByWorkspace[activeWorkspaceId] ?? {};
  const setExpanded = (updater: (current: Record<string, boolean>) => Record<string, boolean>) =>
    setSidebarExpanded(activeWorkspaceId, updater);
  const [diffSelection, setDiffSelection] = useState<string[]>([]);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSelectedIds, setMergeSelectedIds] = useState<string[]>([]);
  const [mergeName, setMergeName] = useState('Merged Collection');
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [exportTarget, setExportTarget] = useState<{ id: string; name: string } | null>(null);
  const [exportFormat, setExportFormat] = useState<'postpecker-native' | 'postman-v2.1' | 'openapi-3'>('postpecker-native');
  const [exporting, setExporting] = useState(false);
  const [bulkEnvTarget, setBulkEnvTarget] = useState<Environment | null>(null);
  const [bulkEnvText, setBulkEnvText] = useState('');
  const [bulkEnvMode, setBulkEnvMode] = useState<'merge' | 'replace'>('merge');
  const [bulkEnvError, setBulkEnvError] = useState<string | null>(null);
  const [newRequestTarget, setNewRequestTarget] = useState<{ collectionId: string | null; folderId: string | null } | null>(null);
  const [movingRequest, setMovingRequest] = useState<RequestDefinition | null>(null);
  const [moveCollectionId, setMoveCollectionId] = useState('');
  const [moveFolderId, setMoveFolderId] = useState('');
  const [moveError, setMoveError] = useState('');
  const [newRequestName, setNewRequestName] = useState('New Request');
  const [newRequestKind, setNewRequestKind] = useState<'http' | 'graphql' | 'websocket' | 'sse' | 'grpc'>('http');
  const [newRequestMethod, setNewRequestMethod] = useState<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'>('GET');
  const [dragItem, setDragItem] = useState<{ kind: 'request' | 'folder'; id: string; collectionId: string | null } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ kind: 'collection' | 'folder'; id: string } | null>(null);

  const isDescendantFolder = (candidateParentId: string, draggedFolderId: string): boolean => {
    let cur: string | null = candidateParentId;
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      if (cur === draggedFolderId) return true;
      seen.add(cur);
      const found = folders.find((f) => f.id === cur);
      cur = found?.parentFolderId ?? null;
    }
    return false;
  };

  const showError = (title: string) => (err: unknown) => {
    void uiAlert(err instanceof Error ? err.message : 'Operation failed', title);
  };

  const invalidateTree = () => {
    queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
  };

  type WorkspaceTreeCache = {
    items: Collection[];
    folders: Folder[];
    requests: RequestDefinition[];
  };

  const removeCollectionFromCache = async (collectionId: string) => {
    await queryClient.cancelQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
    const previous = queryClient.getQueriesData<WorkspaceTreeCache>({
      queryKey: ['workspace-tree', activeWorkspaceId],
    });
    queryClient.setQueriesData<WorkspaceTreeCache>(
      { queryKey: ['workspace-tree', activeWorkspaceId] },
      (old) =>
        old
          ? {
            items: old.items.filter((c) => c.id !== collectionId),
            folders: old.folders.filter((f) => f.collectionId !== collectionId),
            requests: old.requests.filter((r) => r.collectionId !== collectionId),
          }
          : old,
    );
    const state = useAppStore.getState();
    for (const tab of state.openTabs) {
      if (tab.draft.collectionId === collectionId) {
        state.closeTab(tab.id);
      }
    }
    return previous;
  };

  const createColMutation = useMutation({
    mutationFn: (name: string) =>
      postpeckerApi.createCollection({ workspaceId: activeWorkspaceId, name }),
    onSuccess: (col) => {
      setExpanded((e) => ({ ...e, [col.id]: true }));
      invalidateTree();
    },
    onError: showError('Create Collection Failed'),
  });

  const renameColMutation = useMutation({
    mutationFn: (vars: { id: string; name: string }) =>
      postpeckerApi.updateCollection(vars.id, { name: vars.name }),
    onSuccess: invalidateTree,
    onError: showError('Rename Collection Failed'),
  });

  const mergeColMutation = useMutation({
    mutationFn: (payload: { collectionIds: string[]; name: string; deleteSources: boolean }) =>
      postpeckerApi.mergeCollections({
        workspaceId: activeWorkspaceId,
        ...payload,
      }),
    onSuccess: (res) => {
      queryClient.setQueriesData<WorkspaceTreeCache>(
        { queryKey: ['workspace-tree', activeWorkspaceId] },
        (old) =>
          old
            ? {
              ...old,
              items: old.items.some((c) => c.id === res.collection.id)
                ? old.items
                : [...old.items, res.collection],
            }
            : old,
      );
      setSidebarSearch('');
      setExpanded((e) => ({ ...e, [res.collection.id]: true }));
      setMergeOpen(false);
      setMergeSelectedIds([]);
      setMergeError(null);
      invalidateTree();
      void uiAlert(
        `Merged ${res.mergedCount} collections (${res.requestCount} requests) into "${res.collection.name}".`,
        'Collections Merged',
      );
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Failed to merge collections';
      setMergeError(msg);
      void uiAlert(msg, 'Merge Collections Failed');
    },
  });

  const deleteColMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.deleteCollection(id),
    onMutate: async (id) => ({ previous: await removeCollectionFromCache(id) }),
    onError: (err, _id, ctx) => {
      if (ctx?.previous) {
        for (const [key, data] of ctx.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      void uiAlert(err instanceof Error ? err.message : 'Failed to delete collection', 'Delete Failed');
    },
    onSettled: () => {
      invalidateTree();
      queryClient.invalidateQueries({ queryKey: ['environments', activeWorkspaceId] });
    },
  });

  const leaveColMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.leaveCollection(id),
    onMutate: async (id) => ({ previous: await removeCollectionFromCache(id) }),
    onError: (err, _id, ctx) => {
      if (ctx?.previous) {
        for (const [key, data] of ctx.previous) {
          queryClient.setQueryData(key, data);
        }
      }
      void uiAlert(err instanceof Error ? err.message : 'Failed to remove collection', 'Remove Failed');
    },
    onSettled: () => {
      invalidateTree();
      queryClient.invalidateQueries({ queryKey: ['environments', activeWorkspaceId] });
    },
  });

  const createFolderMutation = useMutation({
    mutationFn: (vars: { collectionId: string; parentFolderId: string | null; name: string }) =>
      postpeckerApi.createFolder({
        workspaceId: activeWorkspaceId,
        collectionId: vars.collectionId,
        parentFolderId: vars.parentFolderId,
        name: vars.name,
      }),
    onSuccess: (fol) => {
      setExpanded((e) => ({ ...e, [fol.collectionId]: true, [fol.id]: true }));
      invalidateTree();
    },
    onError: showError('Create Folder Failed'),
  });

  const renameFolderMutation = useMutation({
    mutationFn: (vars: { id: string; name: string }) =>
      postpeckerApi.updateFolder(vars.id, { name: vars.name }),
    onSuccess: invalidateTree,
    onError: showError('Rename Folder Failed'),
  });

  const deleteFolderMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.deleteFolder(id),
    onSuccess: invalidateTree,
    onError: showError('Delete Folder Failed'),
  });

  const createRequestMutation = useMutation({
    mutationFn: (vars: {
      collectionId: string | null;
      folderId: string | null;
      name: string;
      protocol?: RequestDefinition['protocol'];
      method?: string;
      urlTemplate?: string;
      body?: RequestDefinition['body'];
    }) =>
      postpeckerApi.createRequest({
        workspaceId: activeWorkspaceId,
        collectionId: vars.collectionId,
        folderId: vars.folderId,
        name: vars.name,
        protocol: vars.protocol ?? newRequestKind,
        method: vars.method ?? 'GET',
        urlTemplate: vars.urlTemplate ?? 'http://127.0.0.1:4000/api/v1/health/live',
        ...(vars.body ? { body: vars.body } : {}),
      }),
    onSuccess: (req) => {
      if (req.collectionId) setExpanded((e) => ({ ...e, [req.collectionId!]: true }));
      setNewRequestTarget(null);
      invalidateTree();
      openRequestTab(req);
    },
  });

  const openNewRequestDialog = (collectionId: string | null, folderId: string | null) => {
    setNewRequestTarget({ collectionId, folderId });
    createRequestMutation.reset();
    setNewRequestName('New Request');
    setNewRequestKind('http');
    setNewRequestMethod('GET');
  };

  const updateRequestMetaMutation = useMutation({
    mutationFn: (vars: { id: string; patch: Partial<RequestDefinition>; expectedVersion?: number }) => {
      const expectedVersion = vars.expectedVersion ?? requests.find(request => request.id === vars.id)?.version;
      if (!expectedVersion) throw new Error('Refresh the request list before updating this request.');
      return postpeckerApi.updateRequest(vars.id, { ...vars.patch, expectedVersion });
    },
    onSuccess: saved => {
      useAppStore.getState().syncRequestMetadata(saved);
      setMovingRequest(null);
      if (saved.collectionId) setExpanded(current => ({ ...current, [saved.collectionId!]: true }));
      invalidateTree();
    },
    onError: error => { setMoveError(error.message); if (!movingRequest) showError('Update Request Failed')(error); },
  });

  const updateFolderMetaMutation = useMutation({
    mutationFn: (vars: { id: string; patch: Partial<Folder> }) =>
      postpeckerApi.updateFolder(vars.id, vars.patch),
    onSuccess: invalidateTree,
    onError: showError('Move Folder Failed'),
  });

  const duplicateRequestMutation = useMutation({
    mutationFn: (req: RequestDefinition) =>
      postpeckerApi.createRequest({
        ...req,
        id: undefined,
        name: `${req.name} (Copy)`,
        version: 1, createdAt: undefined, updatedAt: undefined,
      }),
    onSuccess: (req) => {
      invalidateTree();
      openRequestTab(req);
    },
    onError: showError('Duplicate Request Failed'),
  });

  const deleteRequestMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.deleteRequest(id),
    onSuccess: (_data, id) => {
      closeTab(id);
      invalidateTree();
    },
    onError: showError('Delete Request Failed'),
  });

  const saveEnvMutation = useMutation({
    mutationFn: (env: Partial<Environment> & { workspaceId: string; name: string }) =>
      postpeckerApi.saveEnvironment(env),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['environments', activeWorkspaceId] });
      setActiveEnvironmentId(saved.id);
    },
    onError: showError('Save Environment Failed'),
  });

  const deleteEnvMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.deleteEnvironment(id, activeWorkspaceId),
    onSuccess: (_res, id) => {
      if (activeEnvironmentId === id) setActiveEnvironmentId(null);
      queryClient.setQueriesData<{ items: Environment[] }>(
        { queryKey: ['environments', activeWorkspaceId] },
        (old) => (old ? { items: old.items.filter((e) => e.id !== id) } : old),
      );
      queryClient.invalidateQueries({ queryKey: ['environments', activeWorkspaceId] });
    },
    onError: showError('Delete Environment Failed'),
  });

  const [monitorDetails, setMonitorDetails] = useState<{ id: string; name: string } | null>(null);
  const monitorsQuery = useQuery({
    queryKey: ['monitors', activeWorkspaceId],
    queryFn: () => postpeckerApi.listMonitors(activeWorkspaceId),
    enabled: sidebarTab === 'monitors' && Boolean(activeWorkspaceId),
  });

  const createMonitorMutation = useMutation({
    mutationFn: (payload: { collectionId: string; name: string; intervalMinutes: number; alertWebhookUrl?: string }) =>
      postpeckerApi.createMonitor({ workspaceId: activeWorkspaceId, ...payload }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['monitors', activeWorkspaceId] }),
    onError: showError('Create Monitor Failed'),
  });

  const mockLogsQuery = useQuery({
    queryKey: ['mock-logs', activeWorkspaceId],
    queryFn: () => postpeckerApi.listMockLogs(activeWorkspaceId),
    enabled: sidebarTab === 'mocks' && Boolean(activeWorkspaceId),
  });

  const triggerMonitorMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.triggerMonitor(id, activeWorkspaceId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['monitors', activeWorkspaceId] }),
    onError: showError('Run Monitor Failed'),
  });

  const deleteMonitorMutation = useMutation({
    mutationFn: (id: string) => postpeckerApi.deleteMonitor(id, activeWorkspaceId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['monitors', activeWorkspaceId] }),
    onError: showError('Delete Monitor Failed'),
  });

  const handleExportCollection = (collectionId: string, name: string) => {
    setExportTarget({ id: collectionId, name });
  };

  const runExportCollection = async () => {
    if (!exportTarget) return;
    setExporting(true);
    try {
      const exported = await postpeckerApi.exportCollection(exportTarget.id, exportFormat);
      const blob = new Blob([JSON.stringify(exported.document, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = exportTarget.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'collection';
      const suffix =
        exportFormat === 'postman-v2.1'
          ? 'postman_collection'
          : exportFormat === 'openapi-3'
            ? 'openapi'
            : 'silkkite_collection';
      a.href = url;
      a.download = `${slug}.${suffix}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportTarget(null);
    } catch (err) {
      showError('Export Collection Failed')(err);
    } finally {
      setExporting(false);
    }
  };

  const renderFolderBranch = (collectionId: string | null, parentFolderId: string | null, depth: number) => {
    const childFolders = folders.filter(
      (f) => f.collectionId === collectionId && f.parentFolderId === parentFolderId,
    );
    const childRequests = requests.filter(
      (r) => r.collectionId === collectionId && r.folderId === parentFolderId && (collectionId !== null || !sidebarSearch.trim() || r.name.toLowerCase().includes(sidebarSearch.trim().toLowerCase())),
    );

    return (
      <div
        className={`space-y-0.5 ${depth > 0 ? 'ml-2.5 border-l border-[var(--pp-border)]/80 pl-2' : ''}`}
      >
        {childFolders.map((folder) => {
          const isOpen = expanded[folder.id] ?? false;
          const folderDirectReqs = requests.filter((r) => r.folderId === folder.id).length;
          const folderSubFolders = folders.filter((f) => f.parentFolderId === folder.id).length;
          const folderItemCount = folderDirectReqs + folderSubFolders;
          return (
            <div key={folder.id}>
              <div
                draggable={canEditWorkspace}
                onDragStart={(e) => {
                  e.stopPropagation();
                  setDragItem({ kind: 'folder', id: folder.id, collectionId: folder.collectionId });
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDragItem(null);
                  setDropTarget(null);
                }}
                onDragOver={(e) => {
                  if (!dragItem || !canEditWorkspace) return;
                  if (dragItem.kind === 'folder' && (dragItem.id === folder.id || isDescendantFolder(folder.id, dragItem.id))) {
                    return;
                  }
                  e.preventDefault();
                  e.stopPropagation();
                  if (dropTarget?.kind !== 'folder' || dropTarget.id !== folder.id) {
                    setDropTarget({ kind: 'folder', id: folder.id });
                  }
                }}
                onDragLeave={() => {
                  if (dropTarget?.kind === 'folder' && dropTarget.id === folder.id) {
                    setDropTarget(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!dragItem || !canEditWorkspace) return;
                  if (dragItem.kind === 'request') {
                    updateRequestMetaMutation.mutate({
                      id: dragItem.id,
                      patch: { collectionId: folder.collectionId, folderId: folder.id },
                    });
                    setExpanded((prev) => ({ ...prev, [folder.id]: true }));
                  } else if (
                    dragItem.kind === 'folder' &&
                    dragItem.id !== folder.id &&
                    !isDescendantFolder(folder.id, dragItem.id)
                  ) {
                    updateFolderMetaMutation.mutate({
                      id: dragItem.id,
                      patch: { collectionId: folder.collectionId, parentFolderId: folder.id },
                    });
                    setExpanded((prev) => ({ ...prev, [folder.id]: true }));
                  }
                  setDragItem(null);
                  setDropTarget(null);
                }}
                className={`sidebar-tree-row group relative flex min-h-8 items-center justify-between rounded px-1.5 text-xs transition-colors ${
                  dropTarget?.kind === 'folder' && dropTarget.id === folder.id
                    ? 'bg-[var(--pp-accent)]/15 ring-1 ring-[var(--pp-accent)]'
                    : 'hover:bg-[var(--pp-surface-elevated)]'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setExpanded((e) => ({ ...e, [folder.id]: !isOpen }))}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-medium text-[var(--pp-text)]"
                >
                  {isOpen ? (
                    <ChevronDown className="h-3 w-3 shrink-0 text-[var(--pp-text-muted)]" />
                  ) : (
                    <ChevronRight className="h-3 w-3 shrink-0 text-[var(--pp-text-muted)]" />
                  )}
                  {isOpen ? (
                    <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--pp-text-muted)]" />
                  ) : (
                    <FolderIcon className="h-3.5 w-3.5 shrink-0 text-[var(--pp-text-muted)]" />
                  )}
                  <span className="truncate">{folder.name}</span>
                  <span className="shrink-0 rounded bg-[var(--pp-surface-elevated)] px-1 text-xs font-normal text-[var(--pp-text-muted)]">
                    {folderItemCount}
                  </span>
                </button>
                <div className="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded bg-[var(--pp-surface-elevated)] pl-1.5 opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                  <button
                    type="button"
                    title="New subfolder"
                    onClick={async () => {
                      const name = await uiPrompt('Subfolder name');
                      if (name?.trim()) {
                        createFolderMutation.mutate({
                          collectionId: folder.collectionId,
                          parentFolderId: folder.id,
                          name: name.trim(),
                        });
                      }
                    }}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    <FolderPlus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="New request in folder"
                    onClick={() => openNewRequestDialog(folder.collectionId, folder.id)}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Folder auth & scripts"
                    onClick={() => setEditingFolderId(folder.id)}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Rename folder"
                    onClick={async () => {
                      const name = await uiPrompt('Rename folder', { defaultValue: folder.name });
                      if (name?.trim()) renameFolderMutation.mutate({ id: folder.id, name: name.trim() });
                    }}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Delete folder"
                    onClick={async () => {
                      if (await uiConfirm(`Delete folder "${folder.name}" and its contents?`, { title: 'Delete Folder', danger: true, confirmLabel: 'Delete' })) {
                        deleteFolderMutation.mutate(folder.id);
                      }
                    }}
                    className="rounded p-0.5 text-[var(--pp-danger)] hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
              {isOpen ? renderFolderBranch(collectionId, folder.id, depth + 1) : null}
            </div>
          );
        })}

        {childRequests.map((req) => {
          const reqExamples = examples.filter((ex) => ex.requestId === req.id);
          const examplesKey = `examples:${req.id}`;
          const examplesOpen = expanded[examplesKey] ?? false;
          return (
            <div key={req.id} className="space-y-0">
              <div
                draggable={canEditWorkspace}
                onDragStart={(e) => {
                  e.stopPropagation();
                  setDragItem({ kind: 'request', id: req.id, collectionId: req.collectionId });
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDragItem(null);
                  setDropTarget(null);
                }}
                onDragOver={(e) => {
                  if (!dragItem || !canEditWorkspace || dragItem.kind !== 'request' || dragItem.id === req.id) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (dropTarget?.kind !== 'folder' || dropTarget.id !== `req:${req.id}`) {
                    setDropTarget({ kind: 'folder', id: `req:${req.id}` });
                  }
                }}
                onDragLeave={() => {
                  if (dropTarget?.id === `req:${req.id}`) setDropTarget(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!dragItem || !canEditWorkspace || dragItem.kind !== 'request' || dragItem.id === req.id) return;
                  const targetOrder = Math.max(0, (req.sortOrder ?? 0) - 1);
                  updateRequestMetaMutation.mutate({
                    id: dragItem.id,
                    patch: { collectionId: req.collectionId, folderId: req.folderId, sortOrder: targetOrder },
                  });
                  setDragItem(null);
                  setDropTarget(null);
                }}
                className={`sidebar-tree-row group relative flex min-h-8 items-center justify-between rounded px-1.5 text-xs transition-colors ${activeTabId === req.id
                    ? 'bg-[var(--sk-selected)] font-medium'
                    : 'hover:bg-[var(--pp-surface-elevated)]'
                  } ${dropTarget?.id === `req:${req.id}` ? 'border-t-2 border-[var(--pp-accent)]' : ''} ${canEditWorkspace ? 'cursor-grab active:cursor-grabbing' : ''}`}
              >
                {reqExamples.length > 0 ? (
                  <button
                    type="button"
                    aria-label={`${examplesOpen ? 'Hide' : 'Show'} examples for ${req.name}`}
                    aria-expanded={examplesOpen}
                    title={`${reqExamples.length} saved examples`}
                    onClick={() => setExpanded((current) => ({ ...current, [examplesKey]: !examplesOpen }))}
                    className="mr-1 shrink-0 rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    {examplesOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => openRequestTab(req)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <Badge tone={methodTone(req.method)} className="w-11 shrink-0 justify-center font-mono text-xs">
                    {req.method}
                  </Badge>
                  <span className="truncate text-[var(--pp-text)]">{req.name}</span>
                </button>
                {canEditWorkspace && req.workspaceId === activeWorkspaceId && <div className="pointer-events-none absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded bg-[var(--pp-surface-elevated)] pl-1.5 opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                  <button
                    type="button"
                    title="Rename request"
                    onClick={async () => {
                      const name = await uiPrompt('Rename request', { defaultValue: req.name });
                      if (name?.trim()) updateRequestMetaMutation.mutate({ id: req.id, patch: { name: name.trim() } });
                    }}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    title="Duplicate request"
                    onClick={() => duplicateRequestMutation.mutate(req)}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button type="button" title="Download request JSON" aria-label={`Download request ${req.name}`} onClick={() => {
                    const url = URL.createObjectURL(new Blob([JSON.stringify({ request: req, examples: reqExamples }, null, 2)], { type: 'application/json' }));
                    const link = document.createElement('a'); link.href = url; link.download = `${req.name.replace(/[^a-z0-9_-]+/gi, '-') || 'request'}.request.json`; link.click(); URL.revokeObjectURL(url);
                  }} className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"><Download className="h-3 w-3" /></button>
                  <button
                    type="button"
                    title="Move request"
                    aria-label={`Move request ${req.name}`}
                    onClick={() => { setMovingRequest(req); setMoveCollectionId(req.collectionId ?? ''); setMoveFolderId(req.folderId ?? ''); setMoveError(''); }}
                    className="rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                  >
                    <ArrowRightLeft className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete request ${req.name}`}
                    onClick={() => deleteRequestMutation.mutate(req.id)}
                    className="rounded p-0.5 text-[var(--pp-danger)] hover:bg-rose-500/15"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>}
              </div>
              {reqExamples.length > 0 && examplesOpen ? (
                <div className="ml-4 space-y-0.5 border-l border-[var(--pp-border)] pl-2">
                  {reqExamples.map((ex) => {
                    const exBody = ex.body ?? ex.bodyText ?? '';
                    const exHeaders = (ex.headers ?? []).map((h) => ({
                      name: h.name ?? h.key ?? '',
                      value: h.value,
                    }));
                    const contentType =
                      exHeaders.find((h) => h.name.toLowerCase() === 'content-type')?.value ??
                      (exBody.trim().startsWith('{') || exBody.trim().startsWith('[')
                        ? 'application/json'
                        : 'text/plain');
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        title={`Open saved example: ${ex.name}`}
                        onClick={() => {
                          openRequestTab(req);
                          const now = new Date().toISOString();
                          useAppStore.getState().setResponse(req.id, {
                            runId: ex.id,
                            requestId: req.id,
                            executionMode: 'backend-runner',
                            status: 'completed',
                            statusCode: ex.statusCode,
                            statusText: ex.statusText ?? 'Saved Example',
                            headers: exHeaders,
                            cookies: [],
                            bodyText: exBody,
                            bodyBase64: null,
                            contentType,
                            byteCount: exBody.length,
                            truncated: false,
                            timings: { totalMs: 0, dnsMs: null, connectMs: null, tlsMs: null, ttfbMs: null, downloadMs: null },
                            assertions: [],
                            consoleOutput: [`Loaded saved example "${ex.name}"`],
                            error: null,
                            startedAt: now,
                            finishedAt: now,
                          });
                        }}
                        className="flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-xs text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
                      >
                        <Bookmark className="h-3 w-3 shrink-0 text-[var(--sk-teal)]" />
                        <Badge tone={ex.statusCode < 400 ? 'success' : 'danger'} className="shrink-0 font-mono text-xs">
                          {ex.statusCode}
                        </Badge>
                        <span className="truncate">{ex.name}</span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <aside
      aria-label="Workspace sidebar"
      style={widthPx ? { width: `${widthPx}px` } : undefined}
      className={`flex min-h-0 min-w-0 w-72 shrink-0 flex-col ${sidebarPosition === 'right' ? 'border-l' : 'border-r'} border-[var(--pp-border)] bg-[var(--pp-surface)]`}
    >
      {sidebarTab === 'collections' ? (
        <div className="flex flex-col items-stretch gap-3 border-b border-[var(--pp-border)] px-3 py-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 shrink-0 text-[var(--pp-text-muted)]" />
            <span className="truncate text-xs font-semibold text-[var(--pp-text)]">{workspaceName}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
              {canEditWorkspace && <details data-popup className="relative">
                <summary aria-label="Add request or collection" title="Add request or collection" className="flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border border-[var(--pp-border)] bg-[var(--sk-btn-secondary-bg)] px-2.5 py-1 text-[13px] font-medium text-[var(--sk-btn-secondary-text)] hover:bg-[var(--sk-btn-secondary-hover)]"><Plus className="h-3.5 w-3.5" />New<ChevronDown className="h-3 w-3" /></summary>
                <div className="absolute left-0 top-full z-40 mt-2 grid w-48 gap-1 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-1.5 shadow-lg">
                  <button type="button" className="rounded px-3 py-2 text-left text-xs hover:bg-[var(--pp-surface-elevated)]" onClick={event => { event.currentTarget.closest('details')?.removeAttribute('open'); openNewRequestDialog(null, null); }}>New request</button>
                  <button type="button" className="rounded px-3 py-2 text-left text-xs hover:bg-[var(--pp-surface-elevated)]" onClick={async event => { event.currentTarget.closest('details')?.removeAttribute('open'); const name = await uiPrompt('Collection name', { defaultValue: 'New Collection' }); if (name?.trim()) createColMutation.mutate(name.trim()); }}>New collection</button>
                </div>
              </details>}
            <Button
              size="sm"
              variant="secondary"
              title="Import Postman, OpenAPI, cURL, HAR, or Insomnia"
              onClick={() => {
                if (!isSignedIn) {
                  setAuthModalOpen(true, 'login');
                  return;
                }
                setImportModalOpen(true);
              }}
            >
              <Upload className="h-3 w-3" /> Import
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Join an existing collection using its invite code"
              onClick={async () => {
                if (!isSignedIn) {
                  setAuthModalOpen(true, 'login');
                  return;
                }
                const code = await uiPrompt('Join Collection', {
                  message: 'Enter Collection Code (e.g. PP-A1B2C3)',
                  placeholder: 'PP-A1B2C3',
                  confirmLabel: 'Join',
                  required: true,
                });
                if (!code?.trim()) return;
                try {
                  await postpeckerApi.joinCollectionByCode(code.trim());
                  queryClient.invalidateQueries({ queryKey: ['workspace-tree', activeWorkspaceId] });
                } catch (err) {
                  await uiAlert(err instanceof Error ? err.message : 'Failed to join collection', 'Join Collection Failed');
                }
              }}
            >
              <Link2 className="h-3 w-3" /> Join
            </Button>
          </div>
        </div>
      ) : null}

      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-2.5">
        {sidebarTab === 'collections' ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5">

              <button
                type="button"
                aria-label="Merge Collections"
                title="Merge multiple collections"
                onClick={() => {
                  if (collections.length < 2) {
                    void uiAlert('Create or import at least 2 collections to merge.', 'Merge Collections');
                    return;
                  }
                  setMergeError(null);
                  setMergeSelectedIds(collections.slice(0, 2).map((c) => c.id));
                  setMergeName('Merged Collection');
                  setMergeOpen(true);
                }}
                className="rounded border border-[var(--pp-border)] p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
              >
                <GitMerge className="h-3.5 w-3.5" />
              </button>
              <input
                type="search"
                aria-label="Filter requests and collections"
                placeholder="Search requests & collections"
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-xs text-[var(--pp-text)]"
              />
            </div>

            {isLoading ? (
              <StatusState kind="loading" title="Loading collections" />
            ) : error ? (
              <StatusState kind="error" title="Failed to load collections" description={error.message} />
            ) : collections.length === 0 && !requests.some(request => request.collectionId === null) ? (
              <StatusState
                kind="empty"
                title="Your workspace is ready"
                description="Use + to add a request or collection, or import existing work."
              />
            ) : (
              <div className="space-y-2">
                {renderFolderBranch(null, null, 0)}
                {collections
                  .filter((col) => {
                    const q = sidebarSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      col.name.toLowerCase().includes(q) ||
                      requests.some((r) => r.collectionId === col.id && r.name.toLowerCase().includes(q))
                    );
                  })
                  .map((col) => {
                    const isOpen = expanded[col.id] ?? false;
                    return (
                      <div
                        key={col.id}
                        className="rounded-md border border-[var(--pp-border)] bg-[var(--pp-bg)] p-1.5"
                      >
                        <div
                          onDragOver={(e) => {
                            if (!dragItem || !canEditWorkspace || Boolean(col.isJoined) || col.workspaceId !== activeWorkspaceId) return;
                            e.preventDefault();
                            if (dropTarget?.kind !== 'collection' || dropTarget.id !== col.id) {
                              setDropTarget({ kind: 'collection', id: col.id });
                            }
                          }}
                          onDragLeave={() => {
                            if (dropTarget?.kind === 'collection' && dropTarget.id === col.id) {
                              setDropTarget(null);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (!dragItem || !canEditWorkspace || Boolean(col.isJoined) || col.workspaceId !== activeWorkspaceId) return;
                            if (dragItem.kind === 'request') {
                              updateRequestMetaMutation.mutate({
                                id: dragItem.id,
                                patch: { collectionId: col.id, folderId: null },
                              });
                            } else if (dragItem.kind === 'folder') {
                              updateFolderMetaMutation.mutate({
                                id: dragItem.id,
                                patch: { collectionId: col.id, parentFolderId: null },
                              });
                            }
                            setExpanded((prev) => ({ ...prev, [col.id]: true }));
                            setDragItem(null);
                            setDropTarget(null);
                          }}
                          className={`flex items-center justify-between gap-1 rounded px-1 py-1 transition-colors ${
                            dropTarget?.kind === 'collection' && dropTarget.id === col.id
                              ? 'bg-[var(--pp-accent)]/15 ring-1 ring-[var(--pp-accent)]'
                              : 'hover:bg-[var(--pp-surface)]'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={isOpen ? `Collapse ${col.name}` : `Expand ${col.name}`}
                              aria-expanded={isOpen}
                              onClick={() => setExpanded((e) => ({ ...e, [col.id]: !isOpen }))}
                              className="shrink-0 rounded p-0.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
                            >
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <FolderKanban className="h-3.5 w-3.5 shrink-0 text-[var(--pp-text-muted)]" />
                            <button
                              type="button"
                              title="Open collection overview, authorization & scripts tab"
                              onClick={() => openCollectionTab(col.id)}
                              className="min-w-0 flex-1 truncate text-left text-xs font-semibold text-[var(--pp-text)] hover:text-[var(--sk-brand)]"
                            >
                              {col.name}
                              {Boolean(col.isJoined) || col.workspaceId !== activeWorkspaceId ? (
                                <Badge tone="info" className="ml-1.5 text-xs">
                                  View Only
                                </Badge>
                              ) : null}
                            </button>
                            <span className="shrink-0 rounded-full bg-[var(--pp-surface-elevated)] px-1.5 py-0.5 text-xs font-medium text-[var(--pp-text-muted)]">
                              {requests.filter((r) => r.collectionId === col.id).length}
                            </span>
                          </div>
                          <details data-popup className="relative shrink-0">
                            <summary aria-label={`Actions for ${col.name}`} className="cursor-pointer list-none rounded p-1.5 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"><MoreHorizontal className="h-4 w-4" /></summary>
                            <div className="collection-actions absolute right-0 top-full z-30 mt-1 w-56 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-2 shadow-xl">
                            {canEditWorkspace && !(Boolean(col.isJoined) || col.workspaceId !== activeWorkspaceId) ? (
                              <>
                                <button
                                  type="button"
                                  title="Add folder"
                                  onClick={async () => {
                                    const name = await uiPrompt('Add Folder', {
                                      placeholder: 'e.g. Authentication',
                                      confirmLabel: 'Create Folder',
                                      required: true,
                                    });
                                    if (name?.trim()) {
                                      createFolderMutation.mutate({
                                        collectionId: col.id,
                                        parentFolderId: null,
                                        name: name.trim(),
                                      });
                                    }
                                  }}
                                  className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                                >
                                  <FolderPlus className="h-3.5 w-3.5" /><span>Add folder</span>
                                </button>
                                <button
                                  type="button"
                                  title="Add request"
                                  onClick={() => openNewRequestDialog(col.id, null)}
                                  className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                                >
                                  <Plus className="h-3.5 w-3.5" /><span>Add request</span>
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              title="Run collection"
                              onClick={() => setRunnerCollectionId(col.id)}
                              className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                            >
                              <Play className="h-3.5 w-3.5" /><span>Run collection</span>
                            </button>
                            {canEditWorkspace && !(Boolean(col.isJoined) || col.workspaceId !== activeWorkspaceId) ? (
                              <>
                                <button
                                  type="button"
                                  title="Collection variables & auth"
                                  onClick={() => openCollectionTab(col.id)}
                                  className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" /><span>Collection settings</span>
                                </button>
                                <button
                                  type="button"
                                  title="Rename collection"
                                  onClick={async () => {
                                    const name = await uiPrompt('Rename collection', { defaultValue: col.name });
                                    if (name?.trim()) renameColMutation.mutate({ id: col.id, name: name.trim() });
                                  }}
                                  className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                                >
                                  <Pencil className="h-3.5 w-3.5" /><span>Rename collection</span>
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              title="Export deterministic JSON (secrets masked)"
                              onClick={() => handleExportCollection(col.id, col.name)}
                              className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)]"
                            >
                              <Download className="h-3.5 w-3.5" /><span>Export collection</span>
                            </button>
                            {Boolean(col.isJoined) || col.workspaceId !== activeWorkspaceId ? (
                              <button
                                type="button"
                                title="Remove joined collection from your account"
                                onClick={async () => {
                                  const confirmed = await uiConfirm(
                                    `Remove "${col.name}" from your account? You can re-join later using its invite code.`,
                                    {
                                      title: 'Remove Joined Collection',
                                      confirmLabel: 'Remove',
                                      danger: true,
                                    },
                                  );
                                  if (confirmed) {
                                    leaveColMutation.mutate(col.id);
                                  }
                                }}
                                className="rounded px-1.5 py-0.5 text-xs font-medium text-[var(--pp-danger)] hover:bg-rose-500/15 dark:text-[var(--pp-danger)]"
                              >
                                Remove
                              </button>
                            ) : (
                              <button
                                type="button"
                                title="Delete collection"
                                onClick={async () => {
                                  const confirmed = await uiConfirmWithTypedName({
                                    title: 'Delete Collection',
                                    message: `This will permanently delete "${col.name}" and all of its folders and requests.`,
                                    expectedName: col.name,
                                    confirmLabel: 'Delete Collection',
                                  });
                                  if (confirmed) {
                                    deleteColMutation.mutate(col.id);
                                  }
                                }}
                                className="rounded p-1 text-[var(--pp-danger)] hover:bg-rose-500/15"
                              >
                                <Trash2 className="h-3.5 w-3.5" /><span>Delete collection</span>
                              </button>
                            )}
                            </div>
                          </details>
                        </div>
                        {isOpen ? renderFolderBranch(col.id, null, 0) : null}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        ) : null}

        {sidebarTab === 'environments' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Environments
              </span>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => setGlobalModalOpen(true)}>
                  Globals
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    const name = await uiPrompt('Environment name', { defaultValue: 'Local Dev' });
                    if (name?.trim()) {
                      saveEnvMutation.mutate({
                        workspaceId: activeWorkspaceId,
                        name: name.trim(),
                        variables: [
                          {
                            id: `v-${Date.now()}`,
                            key: 'baseUrl',
                            value: 'http://127.0.0.1:4000',
                            enabled: true,
                            isSecret: false,
                          },
                        ],
                      });
                    }
                  }}
                >
                  <Plus className="h-3.5 w-3.5" /> New
                </Button>
              </div>
            </div>
            {environments.length === 0 ? (
              <StatusState
                kind="empty"
                title="No environments"
                description="Create an environment to manage scoped variables like {{baseUrl}}."
              />
            ) : (
              environments.map((env) => (
                <div
                  key={env.id}
                  className={`space-y-2 rounded border p-2 text-xs ${activeEnvironmentId === env.id
                      ? 'border-[var(--pp-accent)] bg-[var(--pp-surface-elevated)]'
                      : 'border-[var(--pp-border)] bg-[var(--pp-bg)]'
                    }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveEnvironmentId(activeEnvironmentId === env.id ? null : env.id)}
                      className="min-w-0 flex-1 truncate text-left font-semibold text-[var(--pp-text)]"
                      title="Click to toggle active environment"
                    >
                      {activeEnvironmentId === env.id ? '● ' : '○ '}
                      {env.name}
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="shrink-0 !px-1.5 !py-0.5"
                        title="Duplicate environment"
                        onClick={() =>
                          saveEnvMutation.mutate({
                            workspaceId: activeWorkspaceId,
                            name: `${env.name} (Copy)`,
                            variables: env.variables.map((v, idx) => ({ ...v, id: `v-${Date.now()}-${idx}` })),
                          })
                        }
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="shrink-0 whitespace-nowrap !px-1.5 !py-0.5 text-xs"
                        title="Bulk edit or paste all variables (.env / JSON)"
                        onClick={() => {
                          setBulkEnvError(null);
                          setBulkEnvMode('merge');
                          setBulkEnvText(
                            env.variables
                              .map((v) => `${v.key}=${v.isSecret ? '' : v.value}`)
                              .join('\n'),
                          );
                          setBulkEnvTarget(env);
                        }}
                      >
                        Bulk
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="shrink-0 whitespace-nowrap !px-1.5 !py-0.5 text-xs"
                        onClick={async () => {
                          const key = await uiPrompt('Variable key');
                          if (!key?.trim()) return;
                          const value = (await uiPrompt('Variable value')) ?? '';
                          const isSecret = await uiConfirm('Mark as secret (masked in logs/exports)?', {
                            title: 'Secret Variable',
                            confirmLabel: 'Yes, Mark Secret',
                            cancelLabel: 'No',
                          });
                          saveEnvMutation.mutate({
                            ...env,
                            variables: [
                              ...env.variables,
                              {
                                id: `v-${Date.now()}`,
                                key: key.trim(),
                                value,
                                enabled: true,
                                isSecret,
                              },
                            ],
                          });
                        }}
                      >
                        + Var
                      </Button>
                      <button
                        type="button"
                        aria-label={`Delete environment ${env.name}`}
                        onClick={async () => {
                          if (await uiConfirm(`Delete environment "${env.name}"?`, { title: 'Delete Environment', danger: true, confirmLabel: 'Delete' })) {
                            deleteEnvMutation.mutate(env.id);
                          }
                        }}
                        className="rounded p-0.5 text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {env.variables.map((v, vIdx) => (
                      <div key={v.id} className="flex items-center justify-between gap-1.5 font-mono text-xs">
                        <input
                          type="checkbox"
                          checked={v.enabled}
                          aria-label={`Toggle variable ${v.key}`}
                          onChange={(e) =>
                            saveEnvMutation.mutate({
                              ...env,
                              variables: env.variables.map((item, i) =>
                                i === vIdx ? { ...item, enabled: e.target.checked } : item,
                              ),
                            })
                          }
                        />
                        <span className="min-w-0 flex-1 truncate text-[var(--pp-text)]" title={v.key}>{v.key}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextVal = await uiPrompt(`Edit value for ${v.key}`, {
                              defaultValue: v.isSecret ? '' : v.value,
                            });
                            if (nextVal === null) return;
                            saveEnvMutation.mutate({
                              ...env,
                              variables: env.variables.map((item, i) =>
                                i === vIdx ? { ...item, value: nextVal } : item,
                              ),
                            });
                          }}
                          className="min-w-0 max-w-[46%] shrink-0 truncate text-right text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
                          title="Click to edit value"
                        >
                          {v.isSecret ? '••••••••' : v.value || '(empty)'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete variable ${v.key}`}
                          onClick={() =>
                            saveEnvMutation.mutate({
                              ...env,
                              variables: env.variables.filter((_, i) => i !== vIdx),
                            })
                          }
                          className="text-[var(--pp-text-muted)] hover:text-[var(--pp-danger)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {sidebarTab === 'history' ? (
          <div className="space-y-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
              Run History (Redacted)
            </span>
            <p className="text-xs text-[var(--pp-text-muted)]">
              Select two runs to compare status, latency, and body diff.
            </p>
            {diffSelection.length === 2 ? (() => {
              const a = history.find((h) => h.runId === diffSelection[0]);
              const b = history.find((h) => h.runId === diffSelection[1]);
              if (!a || !b) return null;
              const latencyDelta = Math.round(b.timings.totalMs - a.timings.totalMs);
              return (
                <div className="space-y-1.5 rounded border border-[var(--pp-accent)] bg-[var(--pp-bg)] p-2 text-xs">
                  <div className="flex items-center justify-between font-semibold text-[var(--pp-text)]">
                    <span>Response Diff</span>
                    <button type="button" onClick={() => setDiffSelection([])} className="text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]">
                      Clear
                    </button>
                  </div>
                  <div className="font-mono text-[var(--pp-text-muted)]">
                    Status: {a.statusCode ?? a.status} → {b.statusCode ?? b.status}
                  </div>
                  <div className="font-mono text-[var(--pp-text-muted)]">
                    Latency: {Math.round(a.timings.totalMs)}ms → {Math.round(b.timings.totalMs)}ms ({latencyDelta >= 0 ? `+${latencyDelta}` : latencyDelta}ms)
                  </div>
                  <div className="font-mono text-[var(--pp-text-muted)]">
                    Size: {a.byteCount} B → {b.byteCount} B
                  </div>
                  {(a.bodyText || b.bodyText) ? (
                    <div className="max-h-32 overflow-auto rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] p-1.5 font-mono text-xs">
                      {(() => {
                        const linesA = (a.bodyText ?? '').split('\n');
                        const linesB = (b.bodyText ?? '').split('\n');
                        const max = Math.max(linesA.length, linesB.length);
                        const rows: Array<{ key: string; prefix: string; text: string; cls: string }> = [];
                        for (let i = 0; i < Math.min(max, 60); i += 1) {
                          if (linesA[i] === linesB[i]) {
                            if (linesA[i] !== undefined) rows.push({ key: `eq-${i}`, prefix: '  ', text: linesA[i]!, cls: 'text-[var(--pp-text-muted)]' });
                          } else {
                            if (linesA[i] !== undefined) rows.push({ key: `a-${i}`, prefix: '- ', text: linesA[i]!, cls: 'text-[var(--pp-danger)]' });
                            if (linesB[i] !== undefined) rows.push({ key: `b-${i}`, prefix: '+ ', text: linesB[i]!, cls: 'text-[var(--pp-success)]' });
                          }
                        }
                        return rows.map((r) => (
                          <div key={r.key} className={`truncate ${r.cls}`}>
                            {r.prefix}
                            {r.text}
                          </div>
                        ));
                      })()}
                    </div>
                  ) : null}
                </div>
              );
            })() : null}
            {history.length === 0 ? (
              <StatusState
                kind="empty"
                title="No request history"
                description="Executed requests appear here with secrets automatically redacted."
              />
            ) : (
              history.map((item) => {
                const matchedReq = requests.find((r) => r.id === item.requestId);
                const isSelected = diffSelection.includes(item.runId);
                return (
                  <div
                    key={item.runId}
                    className={`rounded border p-2 text-left text-xs ${isSelected ? 'border-[var(--pp-accent)] bg-[var(--pp-surface-elevated)]' : 'border-[var(--pp-border)] bg-[var(--pp-bg)] hover:bg-[var(--pp-surface-elevated)]'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (matchedReq) {
                            openRequestTab(matchedReq);
                            setResponse(matchedReq.id, item);
                          }
                        }}
                        className="flex flex-1 items-center justify-between gap-2 text-left"
                      >
                        <Badge tone={methodTone(item.redactedRequest?.method ?? 'GET')}>
                          {item.redactedRequest?.method ?? 'GET'}
                        </Badge>
                        <span className="font-mono text-xs text-[var(--pp-text-muted)]">
                          {Math.round(item.timings.totalMs)}ms
                        </span>
                        <Badge
                          tone={
                            item.statusCode && item.statusCode < 400
                              ? 'success'
                              : item.status === 'cancelled'
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          {item.statusCode ?? item.status}
                        </Badge>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDiffSelection((prev) =>
                            prev.includes(item.runId)
                              ? prev.filter((id) => id !== item.runId)
                              : [...prev.slice(-1), item.runId],
                          )
                        }
                        className="rounded border border-[var(--pp-border)] px-1.5 py-0.5 text-xs text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
                      >
                        {isSelected ? '✓' : 'Diff'}
                      </button>
                    </div>
                    <div className="mt-1 truncate font-mono text-xs text-[var(--pp-text-muted)]">
                      {item.redactedRequest?.url ?? ''}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : null}

        {sidebarTab === 'monitors' ? (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Monitors
              </span>
              <Button
                size="sm"
                variant="primary"
                disabled={collections.length === 0}
                onClick={async () => {
                  const col = collections[0];
                  if (!col) return;
                  const name = await uiPrompt('Monitor name', { defaultValue: `${col.name} Health` });
                  if (!name?.trim()) return;
                  const alertWebhookUrl = await uiPrompt('Failure Alert Webhook URL (optional)', {
                    placeholder: 'https://hooks.slack.com/services/...',
                  });
                  createMonitorMutation.mutate({
                    collectionId: col.id,
                    name: name.trim(),
                    intervalMinutes: 15,
                    alertWebhookUrl: alertWebhookUrl?.trim() || undefined,
                  });
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New
              </Button>
            </div>
            {(monitorsQuery.data?.items ?? []).length > 0 || history.length > 0 ? (() => {
              const mons = monitorsQuery.data?.items ?? [];
              const runs = history.slice(0, 30);
              const healthyMons = mons.filter((m) => m.lastStatus === 'completed').length;
              const activeMons = mons.filter((m) => Boolean(m.lastStatus)).length;
              const uptimePct =
                activeMons > 0
                  ? Math.round((healthyMons / activeMons) * 100)
                  : runs.length > 0
                    ? Math.round((runs.filter((r) => r.status === 'completed').length / runs.length) * 100)
                    : 100;
              const latencies = runs.map((r) => r.timings.totalMs).filter((ms) => ms > 0);
              const sorted = [...latencies].sort((a, b) => a - b);
              const avgMs = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
              const p95Ms = sorted.length > 0 ? sorted[Math.min(sorted.length - 1, Math.floor(0.95 * (sorted.length - 1)))]! : 0;
              const errRate = runs.length > 0 ? Math.round((runs.filter((r) => r.status !== 'completed' || (r.statusCode ?? 200) >= 500).length / runs.length) * 100) : 0;
              const maxLat = Math.max(1, ...latencies);
              const sparkPoints = latencies
                .slice(0, 20)
                .reverse()
                .map((v, i, arr) => {
                  const x = arr.length > 1 ? (i / (arr.length - 1)) * 180 : 90;
                  const y = 26 - (v / maxLat) * 22;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ');
              return (
                <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5">
                  <div className="text-xs font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                    Uptime &amp; Latency Trend
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                    <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1">
                      <div className="text-xs text-[var(--pp-text-muted)]">Uptime</div>
                      <div className="font-semibold text-[var(--pp-success)]">{uptimePct}%</div>
                    </div>
                    <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1">
                      <div className="text-xs text-[var(--pp-text-muted)]">Error Rate</div>
                      <div className={`font-semibold ${errRate > 0 ? 'text-[var(--pp-danger)]' : 'text-[var(--pp-text)]'}`}>{errRate}%</div>
                    </div>
                    <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1">
                      <div className="text-xs text-[var(--pp-text-muted)]">Avg Latency</div>
                      <div className="font-semibold text-[var(--pp-text)]">{avgMs.toFixed(0)} ms</div>
                    </div>
                    <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1">
                      <div className="text-xs text-[var(--pp-text-muted)]">p95 Latency</div>
                      <div className="font-semibold text-[var(--pp-warning)]">{p95Ms.toFixed(0)} ms</div>
                    </div>
                  </div>
                  {latencies.length > 1 ? (
                    <svg viewBox="0 0 180 30" className="h-8 w-full overflow-visible rounded bg-[var(--pp-surface)] p-1">
                      <polyline
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        className="text-[var(--pp-accent)]"
                        points={sparkPoints}
                      />
                    </svg>
                  ) : null}
                </div>
              );
            })() : null}
            {(monitorsQuery.data?.items ?? []).length === 0 ? (
              <StatusState
                kind="empty"
                title="No monitors"
                description="Create a monitor to run automatically on the backend, even when this browser is closed."
              />
            ) : (
              monitorsQuery.data?.items.map((mon) => (
                <div key={mon.id} className="space-y-1.5 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate font-semibold text-[var(--pp-text)]">{mon.name}</span>
                    <Badge tone={mon.lastStatus === 'completed' ? 'success' : mon.lastStatus ? 'danger' : 'neutral'}>
                      {mon.running ? 'running' : mon.lastStatus ?? 'scheduled'}
                    </Badge>
                  </div>
                  <div className="text-xs text-[var(--pp-text-muted)]">
                    Every {mon.intervalMinutes}m {mon.lastRunAt ? `· Last: ${new Date(mon.lastRunAt).toLocaleString()}` : ''}
                    {mon.nextRunAt ? <p>Next: {new Date(mon.nextRunAt).toLocaleString()}</p> : null}
                    {mon.lastAlertStatus ? <p>Alert: {mon.lastAlertStatus}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="ghost" onClick={() => setMonitorDetails({ id: mon.id, name: mon.name })}>History & alerts</Button>
                    <Button size="sm" variant="secondary" disabled={mon.running || triggerMonitorMutation.isPending} onClick={() => triggerMonitorMutation.mutate(mon.id)}>
                      <Play className="h-3 w-3" /> Run Now
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => deleteMonitorMutation.mutate(mon.id)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : null}

        {sidebarTab === 'mocks' ? (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[var(--pp-text-muted)]">
                Mock Server Routes
              </span>
              <Button size="sm" variant="ghost" onClick={() => void mockLogsQuery.refetch()}>
                Logs ({mockLogsQuery.data?.items.length ?? 0})
              </Button>
            </div>
            <p className="text-xs text-[var(--pp-text-muted)]">
              Saved examples serve at <code>/api/v1/mock/{activeWorkspaceId}/&lt;path&gt;</code>. Add <code>?__stateful=true</code> for stateful CRUD mocks.
            </p>
            {(mockLogsQuery.data?.items ?? []).length > 0 ? (
              <div className="max-h-28 space-y-1 overflow-y-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">
                {mockLogsQuery.data?.items.slice(0, 8).map((log) => (
                  <div key={log.id} className="flex items-center justify-between font-mono text-xs">
                    <span className="truncate text-[var(--pp-text)]">
                      {log.method} {log.path} {log.stateful ? '(stateful)' : ''}
                    </span>
                    <Badge tone={log.statusCode < 400 ? 'success' : 'danger'}>{log.statusCode}</Badge>
                  </div>
                ))}
              </div>
            ) : null}
            {requests.length === 0 ? (
              <StatusState
                kind="empty"
                title="No mockable requests"
                description="Create a request and save an example response to serve mock responses."
              />
            ) : (
              requests.map((r) => {
                let pathname = '/';
                try {
                  pathname = new URL(r.urlTemplate.replace(/\{\{[^}]+\}\}/g, 'http://mock.local')).pathname;
                } catch {
                  pathname = '/';
                }
                const mockUrl = `${import.meta.env.VITE_API_BASE_URL || '/api/v1'}/mock/${activeWorkspaceId}${pathname}`;
                return (
                  <div key={r.id} className="space-y-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">
                    <div className="flex items-center justify-between">
                      <Badge tone={methodTone(r.method)}>{r.method}</Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => navigator.clipboard?.writeText(mockUrl)}
                      >
                        <Copy className="h-3 w-3" /> Copy URL
                      </Button>
                    </div>
                    <div className="truncate font-medium text-[var(--pp-text)]">{r.name}</div>
                    <div className="truncate font-mono text-xs text-[var(--pp-text-muted)]">{mockUrl}</div>
                  </div>
                );
              })
            )}
          </div>
        ) : null}
      </div>

      {monitorDetails ? <MonitorDetails key={`${activeWorkspaceId}:${monitorDetails.id}`} id={monitorDetails.id} name={monitorDetails.name} workspaceId={activeWorkspaceId} onClose={() => setMonitorDetails(null)} /> : null}
      {movingRequest && <FeatureDialog title="Move request" onClose={() => setMovingRequest(null)}><form className="space-y-4 p-6" onSubmit={event => { event.preventDefault(); setMoveError(''); updateRequestMetaMutation.mutate({ id: movingRequest.id, expectedVersion: movingRequest.version, patch: { collectionId: moveCollectionId || null, folderId: moveCollectionId ? moveFolderId || null : null } }); }}>
        <p className="text-sm">Choose a new location for <strong>{movingRequest.name}</strong>.</p>
        <label className="block space-y-2 text-xs"><span>Collection</span><select aria-label="Move to collection" value={moveCollectionId} onChange={event => { setMoveCollectionId(event.target.value); setMoveFolderId(''); }} className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2"><option value="">Workspace (no collection)</option>{collections.filter(collection => collection.workspaceId === activeWorkspaceId).map(collection => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select></label>
        {moveCollectionId && <label className="block space-y-2 text-xs"><span>Folder</span><select aria-label="Move to folder" value={moveFolderId} onChange={event => setMoveFolderId(event.target.value)} className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2"><option value="">Collection root</option>{folders.filter(folder => folder.collectionId === moveCollectionId).map(folder => <option key={folder.id} value={folder.id}>{folder.name}</option>)}</select></label>}
        <p className="text-xs leading-relaxed text-[var(--pp-text-muted)]">Inherited authentication and variables will follow the new location. Examples and history stay with this request. Unsaved edits stay in your open tab.</p>
        {moveError && <p role="alert" className="text-xs text-[var(--pp-danger)]">{moveError}</p>}
        <div className="flex justify-end gap-2"><Button onClick={() => setMovingRequest(null)}>Cancel</Button><Button type="submit" variant="primary" disabled={updateRequestMetaMutation.isPending}>{updateRequestMetaMutation.isPending ? 'Moving…' : 'Move request'}</Button></div>
      </form></FeatureDialog>}
      {newRequestTarget ? (
        <FeatureDialog title="Add Request" onClose={() => setNewRequestTarget(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = newRequestName.trim();
              if (!name || !newRequestTarget || createRequestMutation.isPending) return;
              if (newRequestKind === 'graphql') {
                createRequestMutation.mutate({
                  collectionId: newRequestTarget.collectionId,
                  folderId: newRequestTarget.folderId,
                  name,
                  method: 'POST',
                  urlTemplate: 'https://api.example.com/graphql',
                  body: { mode: 'graphql', query: 'query {\n  \n}', variables: '{}' },
                });
              } else if (newRequestKind === 'websocket') {
                createRequestMutation.mutate({
                  collectionId: newRequestTarget.collectionId,
                  folderId: newRequestTarget.folderId,
                  name,
                  method: 'GET',
                  urlTemplate: 'wss://echo.websocket.events',
                });
              } else if (newRequestKind === 'sse') {
                createRequestMutation.mutate({
                  collectionId: newRequestTarget.collectionId,
                  folderId: newRequestTarget.folderId,
                  name,
                  method: 'GET',
                  urlTemplate: 'https://api.example.com/events',
                });
              } else if (newRequestKind === 'grpc') {
                createRequestMutation.mutate({
                  collectionId: newRequestTarget.collectionId,
                  folderId: newRequestTarget.folderId,
                  name,
                  method: 'POST',
                  urlTemplate: 'https://grpc.example.com:443',
                });
              } else {
                createRequestMutation.mutate({
                  collectionId: newRequestTarget.collectionId,
                  folderId: newRequestTarget.folderId,
                  name,
                  method: newRequestMethod,
                  urlTemplate: 'http://127.0.0.1:4000/api/v1/health/live',
                });
              }
            }}
            className="space-y-4 p-5"
          >
            <label className="block text-xs">
              <span className="block mb-1.5 font-medium text-[var(--pp-text-muted)]">Request Name</span>
              <input
                autoFocus
                type="text"
                value={newRequestName}
                onChange={(e) => setNewRequestName(e.target.value)}
                placeholder="New Request"
                className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)] focus:border-[var(--pp-accent)] focus:outline-none"
              />
            </label>
            <label className="block text-xs"><span className="mb-1.5 block font-medium text-[var(--pp-text-muted)]">Save to</span><select aria-label="Request location" value={newRequestTarget.collectionId ?? ''} onChange={event => setNewRequestTarget({ collectionId: event.target.value || null, folderId: null })} className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)]"><option value="">Workspace (no collection)</option>{collections.filter(collection => collection.workspaceId === activeWorkspaceId).map(collection => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select>{newRequestTarget.folderId && <p className="mt-1 text-[var(--pp-text-muted)]">Folder: {folders.find(folder => folder.id === newRequestTarget.folderId)?.name}</p>}</label>
            <label className="block text-xs">
              <span className="block mb-1.5 font-medium text-[var(--pp-text-muted)]">Request Type</span>
              <select
                value={newRequestKind}
                onChange={(e) =>
                  setNewRequestKind(e.target.value as 'http' | 'graphql' | 'websocket' | 'sse' | 'grpc')
                }
                className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)] focus:border-[var(--pp-accent)] focus:outline-none"
              >
                <option value="http">HTTP / REST Request</option>
                <option value="graphql">GraphQL Query / Mutation</option>
                <option value="websocket">WebSocket Connection</option>
                <option value="sse">Server-Sent Events (SSE)</option>
                <option value="grpc">gRPC Unary RPC</option>
              </select>
            </label>
            {newRequestKind === 'http' ? (
              <label className="block text-xs">
                <span className="block mb-1.5 font-medium text-[var(--pp-text-muted)]">HTTP Method</span>
                <select
                  value={newRequestMethod}
                  onChange={(e) =>
                    setNewRequestMethod(
                      e.target.value as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS',
                    )
                  }
                  className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 font-mono text-xs text-[var(--pp-text)] focus:border-[var(--pp-accent)] focus:outline-none"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="PATCH">PATCH</option>
                  <option value="DELETE">DELETE</option>
                  <option value="HEAD">HEAD</option>
                  <option value="OPTIONS">OPTIONS</option>
                </select>
              </label>
            ) : null}
            {createRequestMutation.isError && <p role="alert" className="text-xs text-[var(--pp-danger)]">{createRequestMutation.error instanceof Error ? createRequestMutation.error.message : 'Could not create the request.'}</p>}
            <div className="flex items-center justify-end gap-2 border-t border-[var(--pp-border)] pt-3">
              <Button type="button" size="sm" variant="ghost" onClick={() => setNewRequestTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={createRequestMutation.isPending || !newRequestName.trim()}
              >
                {createRequestMutation.isPending ? 'Creating…' : 'Create Request'}
              </Button>
            </div>
          </form>
        </FeatureDialog>
      ) : null}

      {bulkEnvTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bulk Edit Environment Variables"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-lg space-y-4 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="m-0 text-sm font-bold text-[var(--pp-text)]">
                  Bulk Add / Edit Variables — {bulkEnvTarget.name}
                </h2>
                <p className="m-0 mt-0.5 text-xs text-[var(--pp-text-muted)]">
                  Paste <code className="font-mono">KEY=VALUE</code> lines (.env format) or a JSON object to add/update all variables at once.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close bulk variables modal"
                onClick={() => setBulkEnvTarget(null)}
                className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-4 text-xs text-[var(--pp-text-muted)]">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="bulkEnvMode"
                  checked={bulkEnvMode === 'merge'}
                  onChange={() => setBulkEnvMode('merge')}
                />
                Merge with existing variables
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name="bulkEnvMode"
                  checked={bulkEnvMode === 'replace'}
                  onChange={() => setBulkEnvMode('replace')}
                />
                Replace all variables
              </label>
            </div>

            <textarea
              rows={9}
              aria-label="Bulk environment variables input"
              placeholder={'baseUrl=https://api.example.com\napiKey=your-key\n# Comments and export KEY=VALUE are supported'}
              value={bulkEnvText}
              onChange={(e) => setBulkEnvText(e.target.value)}
              className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] font-mono text-xs text-[var(--pp-text)]"
            />

            {bulkEnvError ? (
              <div role="alert" className="rounded bg-rose-500/15 p-2 text-xs text-[var(--pp-danger)]">
                {bulkEnvError}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setBulkEnvTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={saveEnvMutation.isPending}
                onClick={() => {
                  try {
                    setBulkEnvError(null);
                    const entries = parseBulkVariablesInput(bulkEnvText);
                    const existingMap = new Map(bulkEnvTarget.variables.map((v) => [v.key, v]));
                    let nextVars =
                      bulkEnvMode === 'merge' ? [...bulkEnvTarget.variables] : [];
                    for (const entry of entries) {
                      const prev = existingMap.get(entry.key);
                      const idx = nextVars.findIndex((v) => v.key === entry.key);
                      const updated = {
                        id: prev?.id ?? `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        key: entry.key,
                        value: entry.value === '' && prev?.isSecret ? prev.value : entry.value,
                        enabled: prev?.enabled ?? true,
                        isSecret: prev?.isSecret ?? false,
                      };
                      if (idx >= 0) nextVars[idx] = updated;
                      else nextVars = [...nextVars, updated];
                    }
                    saveEnvMutation.mutate(
                      { ...bulkEnvTarget, variables: nextVars },
                      {
                        onSuccess: () => setBulkEnvTarget(null),
                        onError: (err) =>
                          setBulkEnvError(err instanceof Error ? err.message : 'Failed to save variables'),
                      },
                    );
                  } catch (err) {
                    setBulkEnvError(err instanceof Error ? err.message : 'Invalid variable format');
                  }
                }}
              >
                {saveEnvMutation.isPending ? 'Saving…' : 'Save All Variables'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {exportTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Export Collection"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExportTarget(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--pp-border)] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Download className="h-4 w-4 text-violet-500" />
                <h2 className="m-0 text-sm font-bold text-[var(--pp-text)]">Export Collection</h2>
              </div>
              <button
                type="button"
                aria-label="Close export modal"
                onClick={() => setExportTarget(null)}
                className="rounded p-1 text-[var(--pp-text-muted)] hover:bg-[var(--pp-surface-elevated)] hover:text-[var(--pp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4 p-5">
              <p className="m-0 text-xs leading-relaxed text-[var(--pp-text-muted)]">
                Export <span className="font-semibold text-[var(--pp-text)]">{exportTarget.name}</span> with all secret variables automatically masked.
              </p>
              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-[var(--pp-text)]">Export Format</span>
                <select
                  value={exportFormat}
                  onChange={(e) =>
                    setExportFormat(e.target.value as 'postpecker-native' | 'postman-v2.1' | 'openapi-3')
                  }
                  className="w-full rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text)] focus:border-[var(--pp-accent)] focus:outline-none"
                >
                  <option value="postpecker-native">SilkKite Native JSON (.silkkite_collection.json)</option>
                  <option value="postman-v2.1">Postman v2.1 JSON (.postman_collection.json)</option>
                  <option value="openapi-3">OpenAPI 3.0 JSON (.openapi.json)</option>
                </select>
              </label>
              <div className="rounded-lg border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2 text-xs text-[var(--pp-text-muted)]">
                {exportFormat === 'postpecker-native'
                  ? 'Preserves folders, auth, scripts, variables, and saved examples.'
                  : exportFormat === 'postman-v2.1'
                    ? 'Compatible with Postman Desktop and Web import.'
                    : 'Generates an OpenAPI 3.0 specification for docs and codegen.'}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-[var(--pp-border)] bg-[var(--pp-bg)]/50 px-5 py-3">
              <Button size="sm" variant="ghost" onClick={() => setExportTarget(null)}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" disabled={exporting} onClick={() => void runExportCollection()}>
                <Download className="h-3.5 w-3.5" />
                {exporting ? 'Exporting…' : 'Download JSON'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {mergeOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Merge Collections"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md space-y-4 rounded-xl border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-sm font-bold text-[var(--pp-text)]">Merge Collections</h2>
              <button
                type="button"
                aria-label="Close merge modal"
                onClick={() => setMergeOpen(false)}
                className="rounded p-1 text-[var(--pp-text-muted)] hover:text-[var(--pp-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[var(--pp-text-muted)]">Merged Collection Name</span>
              <input
                type="text"
                value={mergeName}
                onChange={(e) => setMergeName(e.target.value)}
                placeholder="Merged Collection"
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-xs text-[var(--pp-text)]"
              />
            </label>

            <div className="space-y-1.5 text-xs">
              <span className="block font-medium text-[var(--pp-text-muted)]">
                Select Collections ({mergeSelectedIds.length} selected, min 2)
              </span>
              <div className="max-h-44 space-y-1 overflow-y-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2">
                {collections.map((c) => {
                  const checked = mergeSelectedIds.includes(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-2 text-[var(--pp-text)]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setMergeSelectedIds((prev) =>
                            e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id),
                          );
                        }}
                      />
                      <span className="truncate">{c.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {mergeError ? (
              <div role="alert" className="rounded bg-rose-500/15 p-2 text-xs text-[var(--pp-danger)]">
                {mergeError}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setMergeOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={mergeColMutation.isPending || mergeSelectedIds.length < 2 || !mergeName.trim()}
                onClick={() => {
                  setMergeError(null);
                  mergeColMutation.mutate({
                    collectionIds: mergeSelectedIds,
                    name: mergeName.trim(),
                    deleteSources: false,
                  });
                }}
              >
                {mergeColMutation.isPending ? 'Merging…' : 'Merge Collections'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </aside>
  );
}

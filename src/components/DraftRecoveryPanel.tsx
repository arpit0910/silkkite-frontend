import { listRecoveryDrafts, recoveryOwnerFromToken, removeRecoveryDraft } from '../api/draft-recovery.js';
import { useAppStore } from '../store/useAppStore.js';
import { Button } from '../ui/index.js';
import { uiConfirm } from './DialogModal.js';
import { useState } from 'react';
export function DraftRecoveryPanel() {
  const { sessionToken, activeWorkspaceId, openTabs, restoreDraft } = useAppStore();
  const [, refresh] = useState(0);
  const owner = recoveryOwnerFromToken(sessionToken);
  if (!owner) return null;
  const drafts = listRecoveryDrafts(owner).filter(item => item.request.workspaceId === activeWorkspaceId && !openTabs.some(tab => tab.id === item.request.id));
  if (!drafts.length) return null;
  return <details className="border-b border-[var(--pp-border)] bg-[var(--pp-surface)] px-4 py-2 text-sm">
    <summary className="cursor-pointer font-medium">Recover closed drafts ({drafts.length})</summary>
    <p className="my-2 text-[var(--pp-text-muted)]">Unsaved copies kept on this device for your account. Restore a copy, then Save to sync it. Drafts can include credentials; clear them on shared devices.</p>
    <ul className="list-none space-y-2 p-0">{drafts.map(item => <li className="flex flex-wrap items-center gap-3" key={item.request.id}><span className="min-w-0 flex-1 break-words">{item.request.name} · {new Date(item.savedAt).toLocaleString()}</span><Button size="sm" onClick={() => restoreDraft(item.request)}>Restore draft</Button><Button size="sm" variant="ghost" onClick={async () => { if (await uiConfirm('Delete this recovery copy from this device?')) { removeRecoveryDraft(owner, item.request.id); refresh(value => value + 1); } }}>Delete copy</Button></li>)}</ul>
  </details>;
}

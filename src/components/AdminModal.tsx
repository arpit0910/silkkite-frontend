import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Role } from '../contracts/index.js';
import { Badge, Button, StatusState } from '../ui/index.js';
import { Copy, Plus, UserPlus } from 'lucide-react';
import { ApiClientError, postpeckerApi } from '../api/client.js';
import { useAppStore } from '../store/useAppStore.js';

interface AdminModalProps {
  organisationId: string;
  invitationToken?: string;
  onInvitationConsumed?: () => void;
}

export function AdminModal({ organisationId, invitationToken, onInvitationConsumed }: AdminModalProps) {
  const queryClient = useQueryClient();
  const { adminModalOpen, setAdminModalOpen, setActiveWorkspaceId, setAuthToken } = useAppStore();
  const [tab, setTab] = useState<'invite' | 'teams' | 'members' | 'sso' | 'analytics' | 'audit'>('invite');
  const [samlEnabled, setSamlEnabled] = useState(false);
  const [idpEntityId, setIdpEntityId] = useState('');
  const [idpSsoUrl, setIdpSsoUrl] = useState('');
  const [idpCertPem, setIdpCertPem] = useState('');
  const [scimEnabled, setScimEnabled] = useState(false);
  const [scimToken, setScimToken] = useState('');
  const [ssoMeta, setSsoMeta] = useState<{ spEntityId: string; acsUrl: string; metadataUrl: string; scimBaseUrl: string } | null>(null);
  const [analytics, setAnalytics] = useState<Awaited<ReturnType<typeof postpeckerApi.getOrgAnalytics>> | null>(null);
  const [govPolicy, setGovPolicy] = useState({
    requireAuth: true,
    requireDescriptions: true,
    requireHttps: true,
    namingConvention: 'any' as 'any' | 'kebab-case' | 'Title Case',
    minScore: 75,
  });
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('EDITOR');
  const [joinToken, setJoinToken] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<Role>('EDITOR');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [settingsReady, setSettingsReady] = useState(false);
  const [ssoPolicy, setSsoPolicy] = useState<{ defaultRole: Role; groupRoleMap: Record<string, string> }>({ defaultRole: 'VIEWER', groupRoleMap: {} });
  const settingsAction = useMutation({ onMutate: () => { setActionError(null); setFeedback(null); }, mutationFn: (task: () => Promise<void>) => task(), onError: error => setActionError(error instanceof Error ? error.message : 'Could not save settings. Check the connection and try again.') });
  useEffect(() => {
    if (!adminModalOpen || !invitationToken) return;
    setJoinToken(invitationToken);
    setTab('invite');
    setFeedback('Your invitation is ready. Select Join Team to accept it using the email address that received the invitation.');
    onInvitationConsumed?.();
  }, [adminModalOpen, invitationToken, onInvitationConsumed]);


  const orgsQuery = useQuery({
    queryKey: ['organisations'],
    queryFn: postpeckerApi.listOrganisations,
    enabled: adminModalOpen,
  });

  const invitationsQuery = useQuery({
    queryKey: ['invitations', organisationId],
    queryFn: () => postpeckerApi.listInvitations(organisationId),
    enabled: adminModalOpen && tab === 'invite' && Boolean(organisationId),
  });

  const membersQuery = useQuery({
    queryKey: ['org-members', organisationId],
    queryFn: () => postpeckerApi.listOrgMembers(organisationId),
    enabled: adminModalOpen && tab === 'members' && Boolean(organisationId),
  });

  const auditQuery = useQuery({
    queryKey: ['audit-logs', organisationId],
    queryFn: postpeckerApi.listAuditLogs,
    enabled: adminModalOpen && tab === 'audit',
  });

  const createInviteMutation = useMutation({
    onMutate: () => { setActionError(null); setFeedback(null); },
    mutationFn: () => postpeckerApi.createInvitation(organisationId, { email: inviteEmail, role: inviteRole }),
    onSuccess: (inv) => {
      setInviteEmail('');
      setFeedback(inv.memberUpdated ? `Updated ${inv.email} to ${inv.role}.` : inv.emailSent ? `Invitation emailed to ${inv.email}.` : `Invite created, but the email could not be sent. Share this token with ${inv.email}: ${inv.token}`);
      queryClient.invalidateQueries({ queryKey: ['invitations', organisationId] });
      queryClient.invalidateQueries({ queryKey: ['org-members', organisationId] });
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Failed to create invite'),
  });

  const revokeInviteMutation = useMutation({
    onMutate: () => { setActionError(null); setFeedback(null); },
    onError: error => setActionError(error instanceof Error ? error.message : 'Could not revoke invitation.'),
    mutationFn: (inviteId: string) => postpeckerApi.revokeInvitation(organisationId, inviteId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['invitations', organisationId] }),
  });

  const acceptInviteMutation = useMutation({
    mutationFn: () => postpeckerApi.acceptInvitation(joinToken),
    onSuccess: (res) => {
      useAppStore.getState().setAuthToken(res.accessToken);
      setJoinToken('');
      setFeedback(`Joined team "${res.organisation.name}" as ${res.role}`);
      queryClient.invalidateQueries();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Failed to accept invitation'),
  });

  const createTeamMutation = useMutation({
    mutationFn: () => postpeckerApi.createOrganisation(newTeamName.trim()),
    onSuccess: (res) => {
      setAuthToken(res.accessToken);
      setNewTeamName('');
      setActiveWorkspaceId(res.workspace.id);
      setFeedback(`Created team "${res.name}" and switched to it.`);
      queryClient.invalidateQueries();
    },
    onError: (err) => setActionError(err instanceof Error ? err.message : 'Failed to create team'),
  });

  const switchTeamMutation = useMutation({
    onError: error => setActionError(error instanceof Error ? error.message : 'Could not switch team.'),
    mutationFn: (orgId: string) => postpeckerApi.switchOrganisation(orgId),
    onSuccess: (res) => {
      setAuthToken(res.accessToken);
      setFeedback(`Switched to team ${res.user.organisationId}`);
      queryClient.invalidateQueries();
    },
  });

  const addMutation = useMutation({
    mutationFn: () => postpeckerApi.addOrgMember(organisationId, { email, displayName, role }),
    onSuccess: () => {
      setEmail('');
      setDisplayName('');
      queryClient.invalidateQueries({ queryKey: ['org-members', organisationId] });
      queryClient.invalidateQueries({ queryKey: ['audit-logs', organisationId] });
    },
  });

  const updateRoleMutation = useMutation({
    onMutate: () => { setActionError(null); setFeedback(null); },
    mutationFn: ({ memberId, role }: { memberId: string; role: Role }) => postpeckerApi.updateOrgMemberRole(organisationId, memberId, role),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['org-members', organisationId] }),
    onError: error => setActionError(error instanceof Error ? error.message : 'Could not update member role.'),
  });

  const removeMutation = useMutation({
    onMutate: () => setActionError(null),
    onError: error => setActionError(error instanceof Error ? error.message : 'Could not remove member.'),
    mutationFn: (memberId: string) => postpeckerApi.removeOrgMember(organisationId, memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-members', organisationId] });
      queryClient.invalidateQueries({ queryKey: ['invitations', organisationId] });
    },
  });

  useEffect(() => {
    if (!adminModalOpen || !organisationId) return;
    if (tab === 'sso') {
      setSettingsReady(false);
      void postpeckerApi.getSsoScimConfig(organisationId).then((cfg) => {
        setSamlEnabled(false); setSettingsReady(true); setSsoPolicy({ defaultRole: cfg.defaultRole as Role, groupRoleMap: cfg.groupRoleMap });
        setIdpEntityId(cfg.idpEntityId);
        setIdpSsoUrl(cfg.idpSsoUrl);
        setIdpCertPem(cfg.idpCertPem);
        setScimEnabled(cfg.scimEnabled);
        setScimToken(cfg.scimBearerToken);
        setSsoMeta({
          spEntityId: cfg.spEntityId,
          acsUrl: cfg.acsUrl,
          metadataUrl: cfg.metadataUrl,
          scimBaseUrl: cfg.scimBaseUrl,
        });
      }).catch(error => setActionError(error instanceof Error ? error.message : 'Could not load settings. Try again.'));
    } else if (tab === 'analytics') {
      setSettingsReady(false);
      void Promise.all([
        postpeckerApi.getOrgAnalytics(organisationId),
        postpeckerApi.getOrgGovernancePolicy(organisationId),
      ]).then(([a, p]) => {
        setSettingsReady(true); setAnalytics(a);
        setGovPolicy(p);
      }).catch(error => setActionError(error instanceof Error ? error.message : 'Could not load settings. Try again.'));
    }
  }, [adminModalOpen, organisationId, tab, reloadVersion]);

  if (!adminModalOpen) return null;

  const auditDenied = auditQuery.error instanceof ApiClientError && auditQuery.error.status === 403;
  const inviteDenied = invitationsQuery.error instanceof ApiClientError && invitationsQuery.error.status === 403;

  return (
    <div
      role="dialog"
      onClick={(event) => { if (event.target === event.currentTarget) { setAdminModalOpen(false); } }}
      aria-modal="true"
      aria-label="Team, Invitations and Governance"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl overflow-y-auto space-y-4 rounded-lg border border-[var(--pp-border)] bg-[var(--pp-surface)] p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="m-0 min-w-0 break-words text-base font-bold text-[var(--pp-text)]">
            Team & Invitations ({organisationId})
          </h2>
          <Button size="sm" variant="ghost" onClick={() => setAdminModalOpen(false)}>
            Close
          </Button>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 border-b border-[var(--pp-border)] text-xs">
          {([
            ['invite', 'Invite & Join'],
            ['teams', 'Teams'],
            ['members', 'Members'],
            ['sso', 'SSO & SCIM'],
            ['analytics', 'Governance & Analytics'],
            ['audit', 'Audit Log'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFeedback(null); setActionError(null);
                setTab(key);
              }}
              className={`py-1.5 ${
                tab === key
                  ? 'border-b-2 border-[var(--pp-accent)] font-semibold text-[var(--pp-text)]'
                  : 'text-[var(--pp-text-muted)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === 'sso' || tab === 'analytics') && !settingsReady && !actionError ? <p role="status" className="p-3 text-xs text-[var(--pp-text-muted)]">Loading team settings…</p> : null}
        {actionError ? <div role="alert" className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 text-xs text-[var(--pp-danger)]"><p>{actionError}</p>{tab === 'sso' || tab === 'analytics' ? <Button size="sm" variant="ghost" onClick={() => { setActionError(null); setReloadVersion(version => version + 1); }}>Retry loading settings</Button> : null}</div> : null}

        {feedback ? (
          <div role="status" className="break-words rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2 text-xs text-[var(--pp-text)]">
            {feedback}
          </div>
        ) : null}

        {tab === 'invite' ? (
          <div className="space-y-4 text-xs">
            <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
              <div className="font-semibold text-[var(--pp-text)]">Invite someone to your team</div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="email"
                  placeholder="teammate@company.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="min-w-48 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Role)}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-1.5 text-[var(--pp-text)]"
                >
                  <option value="ADMIN">ADMIN</option>
                  <option value="EDITOR">EDITOR</option>
                  <option value="TESTER">TESTER</option>
                  <option value="VIEWER">VIEWER</option>
                </select>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!inviteEmail.trim() || createInviteMutation.isPending}
                  onClick={() => createInviteMutation.mutate()}
                >
                  <UserPlus className="h-3.5 w-3.5" /> Send Invite
                </Button>
              </div>
              {inviteDenied ? (
                <p className="text-[var(--pp-text-muted)]">Only team OWNER or ADMIN can send invitations.</p>
              ) : (
                <div className="max-h-36 space-y-1.5 overflow-y-auto pt-1">
                  {(invitationsQuery.data?.items ?? []).map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[var(--pp-text)]">{inv.email}</span>{' '}
                        <Badge tone={inv.status === 'accepted' ? 'success' : 'neutral'}>{inv.role}</Badge>{' '}
                        <Badge tone={inv.status === 'accepted' ? 'success' : 'warning'}>{inv.status}</Badge>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {inv.status === 'pending' ? <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            navigator.clipboard?.writeText(inv.token);
                            setFeedback(`Copied invite token for ${inv.email}`);
                          }}
                        >
                          <Copy className="h-3 w-3" /> Copy Token
                        </Button> : null}
                        {inv.status === 'pending' ? (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={revokeInviteMutation.isPending}
                            onClick={() => revokeInviteMutation.mutate(inv.id)}
                          >
                            Revoke
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3">
              <div className="font-semibold text-[var(--pp-text)]">Have an invite token? Join a team</div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Paste invite token (e.g. pp_inv_...)"
                  value={joinToken}
                  onChange={(e) => setJoinToken(e.target.value)}
                  className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[var(--pp-text)] placeholder:text-[var(--pp-text-muted)] placeholder:opacity-100"
                />
                <Button
                  size="sm"
                  variant="primary"
                  disabled={!joinToken.trim() || acceptInviteMutation.isPending}
                  onClick={() => acceptInviteMutation.mutate()}
                >
                  Join Team
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'teams' ? (
          <div className="space-y-4 text-xs">
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="New team name (e.g. Platform Engineering)"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2.5 py-1.5 text-[var(--pp-text)]"
              />
              <Button
                size="sm"
                variant="primary"
                disabled={!newTeamName.trim() || createTeamMutation.isPending}
                onClick={() => createTeamMutation.mutate()}
              >
                <Plus className="h-3.5 w-3.5" /> Create Team
              </Button>
            </div>
            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              {(orgsQuery.data?.items ?? []).map((org) => (
                <div
                  key={org.id}
                  className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2"
                >
                  <div>
                    <div className="font-semibold text-[var(--pp-text)]">{org.name}</div>
                    <div className="text-[11px] text-[var(--pp-text-muted)]">{org.id}</div>
                  </div>
                  {org.id === organisationId ? (
                    <Badge tone="success">Active</Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={switchTeamMutation.isPending}
                      onClick={() => switchTeamMutation.mutate(org.id)}
                    >
                      Switch
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {tab === 'members' ? (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-4 gap-2">
              <input
                type="email"
                placeholder="Member email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-[var(--pp-text)]"
              />
              <input
                type="text"
                placeholder="Display name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-[var(--pp-text)]"
              />
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as Role)}
                className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-[var(--pp-text)]"
              >
                <option value="ADMIN">ADMIN</option>
                <option value="EDITOR">EDITOR</option>
                <option value="TESTER">TESTER</option>
                <option value="VIEWER">VIEWER</option>
              </select>
              <Button
                size="sm"
                variant="primary"
                disabled={!email || !displayName || addMutation.isPending}
                onClick={() => addMutation.mutate()}
              >
                Add Member
              </Button>
            </div>
            {addMutation.error ? (
              <div role="alert" className="rounded bg-[var(--pp-danger-bg)] p-2 text-[var(--pp-danger)]">
                {addMutation.error instanceof Error ? addMutation.error.message : 'Failed to add member'}
              </div>
            ) : null}

            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {(membersQuery.data?.items ?? []).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2"
                >
                  <div>
                    <div className="font-semibold text-[var(--pp-text)]">{m.displayName}</div>
                    <div className="text-[var(--pp-text-muted)]">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Role for ${m.email}`}
                      value={m.role}
                      disabled={updateRoleMutation.isPending}
                      onChange={event => updateRoleMutation.mutate({ memberId: m.id, role: event.target.value as Role })}
                      className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-2 py-1 text-[var(--pp-text)]"
                    >
                      {(['VIEWER', 'TESTER', 'EDITOR', 'ADMIN', 'OWNER'] as const).map(value => <option key={value} value={value}>{value}</option>)}
                    </select>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={removeMutation.isPending}
                      onClick={() => removeMutation.mutate(m.id)}
                    >
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {tab === 'sso' ? (
          <div className="space-y-3 text-xs">
            <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--pp-text)]">SAML 2.0 Single Sign-On</span>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={false} disabled />
                  <span>Unavailable</span>
                </label>
              </div>
              <p className="leading-relaxed text-[var(--pp-text-muted)]">SAML authentication is disabled until full assertion validation is available. Email/password and configured OIDC sign-in remain available. Saved IdP settings are retained.</p>
              {ssoMeta && (
                <div className="grid gap-1 font-mono text-[11px] text-[var(--pp-text-muted)]">
                  <div>SP Entity ID: {ssoMeta.spEntityId}</div>
                  <div>ACS URL: {ssoMeta.acsUrl}</div>
                  <div>Metadata URL: {ssoMeta.metadataUrl}</div>
                </div>
              )}
              <input
                type="text"
                placeholder="IdP Entity ID"
                value={idpEntityId}
                onChange={(e) => setIdpEntityId(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-[var(--pp-text)]"
              />
              <input
                type="url"
                placeholder="IdP SSO URL (https://idp.example.com/sso/saml)"
                value={idpSsoUrl}
                onChange={(e) => setIdpSsoUrl(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 text-[var(--pp-text)]"
              />
              <textarea
                rows={3}
                placeholder="IdP X.509 Certificate (PEM)"
                value={idpCertPem}
                onChange={(e) => setIdpCertPem(e.target.value)}
                className="w-full rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--pp-text)]"
              />
            </div>

            <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--pp-text)]">SCIM 2.0 Directory Provisioning</span>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" checked={scimEnabled} onChange={(e) => setScimEnabled(e.target.checked)} />
                  <span>Enabled</span>
                </label>
              </div>
              <div className="font-mono text-[11px] text-[var(--pp-text-muted)]">
                Base URL: {ssoMeta?.scimBaseUrl ?? '/api/v1/scim/v2'}
              </div>
              {scimToken && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={scimToken}
                    className="flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2.5 py-1 font-mono text-[11px] text-[var(--pp-text)]"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void navigator.clipboard.writeText(scimToken);
                      setFeedback('SCIM Bearer token copied.');
                    }}
                  >
                    Copy
                  </Button>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={settingsAction.isPending || !settingsReady}
                  onClick={() => settingsAction.mutate(async () => {
                    const res = await postpeckerApi.updateSsoScimConfig(organisationId, {
                      samlEnabled,
                      idpEntityId,
                      idpSsoUrl,
                      idpCertPem,
                      defaultRole: ssoPolicy.defaultRole,
                      groupRoleMap: ssoPolicy.groupRoleMap,
                      scimEnabled: true,
                      rotateScimToken: true,
                    });
                    setScimEnabled(res.scimEnabled);
                    setScimToken(res.scimBearerToken);
                    setFeedback('Rotated SCIM 2.0 Bearer token.');
                  })}
                >
                  Rotate SCIM Token
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={settingsAction.isPending || !settingsReady}
                  onClick={() => settingsAction.mutate(async () => {
                    const res = await postpeckerApi.updateSsoScimConfig(organisationId, {
                      samlEnabled,
                      idpEntityId,
                      idpSsoUrl,
                      idpCertPem,
                      defaultRole: ssoPolicy.defaultRole,
                      groupRoleMap: ssoPolicy.groupRoleMap,
                      scimEnabled,
                    });
                    setScimToken(res.scimBearerToken);
                    setFeedback('Saved SCIM settings. SAML sign-in remains unavailable.');
                  })}
                >
                  Save SSO & SCIM
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'analytics' ? (
          <div className="space-y-3 text-xs">
            {analytics && (
              <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5">
                  <div className="text-[11px] text-[var(--pp-text-muted)]">Gov Score</div>
                  <div className="text-lg font-bold text-[var(--pp-text)]">{analytics.totals.avgGovernanceScore}/100</div>
                </div>
                <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5">
                  <div className="text-[11px] text-[var(--pp-text-muted)]">API Requests</div>
                  <div className="text-lg font-bold text-[var(--pp-text)]">{analytics.totals.requests}</div>
                </div>
                <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5">
                  <div className="text-[11px] text-[var(--pp-text-muted)]">Total Runs</div>
                  <div className="text-lg font-bold text-[var(--pp-text)]">
                    {analytics.totals.passedRuns}/{analytics.totals.runs} pass
                  </div>
                </div>
                <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2.5">
                  <div className="text-[11px] text-[var(--pp-text-muted)]">Avg Latency</div>
                  <div className="text-lg font-bold text-[var(--pp-text)]">{analytics.totals.avgLatencyMs} ms</div>
                </div>
              </div>
            )}

            <div className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-3 space-y-2">
              <div className="font-semibold text-[var(--pp-text)]">Org-Wide Governance Policy</div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={govPolicy.requireAuth}
                    onChange={(e) => setGovPolicy((p) => ({ ...p, requireAuth: e.target.checked }))}
                  />
                  <span>Require Auth</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={govPolicy.requireHttps}
                    onChange={(e) => setGovPolicy((p) => ({ ...p, requireHttps: e.target.checked }))}
                  />
                  <span>Require HTTPS</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={govPolicy.requireDescriptions}
                    onChange={(e) => setGovPolicy((p) => ({ ...p, requireDescriptions: e.target.checked }))}
                  />
                  <span>Require Descriptions</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <span>Min Score:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={govPolicy.minScore}
                    onChange={(e) => setGovPolicy((p) => ({ ...p, minScore: Number(e.target.value) || 0 }))}
                    className="w-16 rounded border border-[var(--pp-border)] bg-[var(--pp-surface)] px-2 py-0.5"
                  />
                </label>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={settingsAction.isPending || !settingsReady}
                  onClick={() => settingsAction.mutate(async () => {
                    await postpeckerApi.updateOrgGovernancePolicy(organisationId, govPolicy);
                    const refreshed = await postpeckerApi.getOrgAnalytics(organisationId);
                    setAnalytics(refreshed);
                    setFeedback('Org governance policy updated.');
                  })}
                >
                  Save Policy
                </Button>
              </div>
            </div>

            {analytics && analytics.collectionScores.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded border border-[var(--pp-border)] bg-[var(--pp-bg)]">
                {analytics.collectionScores.map((c) => (
                  <div
                    key={c.collectionId}
                    className="flex items-center justify-between border-b border-[var(--pp-border)] px-3 py-1.5 last:border-b-0"
                  >
                    <div>
                      <span className="font-medium text-[var(--pp-text)]">{c.collectionName}</span>
                      <span className="ml-2 text-[11px] text-[var(--pp-text-muted)]">
                        ({c.workspaceName} · {c.requestCount} reqs)
                      </span>
                    </div>
                    <Badge tone={c.compliant ? 'success' : 'danger'}>
                      {c.score}/100 ({c.issueCount} issues)
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {tab === 'audit' ? (
          auditDenied ? (
            <StatusState
              kind="permission_denied"
              title="Audit log restricted"
              description="Only ADMIN or OWNER roles can view organisation audit logs."
            />
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto font-mono text-xs">
              {(auditQuery.data?.items ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] px-3 py-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--pp-text)]">{entry.action}</span>
                    <span className="text-[11px] text-[var(--pp-text-muted)]">{entry.createdAt}</span>
                  </div>
                  <div className="text-[11px] text-[var(--pp-text-muted)]">
                    Actor: {entry.actorId} · {entry.resourceType}:{entry.resourceId}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : null}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { z } from 'zod';
import { Button } from '../ui/index.js';

export type AccessIdentity = { name: string; token: string; tokenVariable?: string; expected: 'allow' | 'deny' };
const ProfileSchema = z.object({ name: z.string().trim().min(1).max(80), identities: z.array(z.object({ name: z.string().trim().min(1).max(80), tokenVariable: z.string().max(200).optional(), expected: z.enum(['allow', 'deny']) })).min(2).max(6) });
const ProfilesSchema = z.array(ProfileSchema).max(20);

export function AuthProfileControls({ collectionId, identities, onLoad }: { collectionId: string; identities: AccessIdentity[]; onLoad: (identities: AccessIdentity[]) => void }) {
  const key = `silkkite:identity-profiles:${collectionId}`;
  const [profiles, setProfiles] = useState<z.infer<typeof ProfilesSchema>>(() => { try { return ProfilesSchema.parse(JSON.parse(localStorage.getItem(key) ?? '[]')); } catch { return []; } });
  const [name, setName] = useState('');
  const [selected, setSelected] = useState('');
  const [note, setNote] = useState('');
  const save = () => { try {
    if (identities.some((identity) => identity.token)) throw new Error('Replace pasted tokens with variable references before saving a profile. Tokens are never stored in profiles.');
    if (!identities.some((identity) => identity.expected === 'allow' && identity.tokenVariable)) throw new Error('Add an allowed identity with a token variable reference.');
    if (!identities.some((identity) => identity.expected === 'deny')) throw new Error('Add an identity expected to be denied.');
    const profile = ProfileSchema.parse({ name, identities: identities.map(({ name: label, expected, tokenVariable }) => ({ name: label, expected, tokenVariable })) });
    const next = ProfilesSchema.parse([...profiles.filter((p) => p.name !== profile.name), profile]);
    localStorage.setItem(key, JSON.stringify(next)); setProfiles(next); setSelected(profile.name); setNote('Saved variable references in this browser. No tokens were stored.');
  } catch (err) { setNote(err instanceof Error ? err.message : 'Could not save profile'); } };
  return <div className="space-y-2 border-b border-[var(--pp-border)] pb-4"><h4 className="font-semibold">Reusable identity profiles</h4><p className="text-xs text-[var(--pp-text-muted)]">Save role names and token variable references in this browser. Values resolve on the server from the selected environment or collection.</p>
    <div className="flex flex-wrap gap-2"><label className="min-w-0 flex-1">Profile name<input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="block w-full rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2" /></label><Button size="sm" onClick={save}>Save profile</Button></div>
    {profiles.length > 0 && <div className="flex flex-wrap gap-2"><select aria-label="Saved identity profile" value={selected} onChange={(e) => setSelected(e.target.value)} className="min-w-0 flex-1 rounded border border-[var(--pp-border)] bg-[var(--pp-bg)] p-2"><option value="">Choose profile</option>{profiles.map((profile) => <option key={profile.name}>{profile.name}</option>)}</select><Button size="sm" disabled={!selected} onClick={() => { const profile = profiles.find((p) => p.name === selected); if (profile) { onLoad(profile.identities.map((identity) => ({ ...identity, token: '' }))); setName(profile.name); setNote('Loaded profile. Select the environment and confirm target authorisation before running.'); } }}>Load</Button><Button size="sm" variant="ghost" disabled={!selected} onClick={() => { try { const next = profiles.filter((p) => p.name !== selected); localStorage.setItem(key, JSON.stringify(next)); setProfiles(next); setSelected(''); setNote('Profile deleted.'); } catch { setNote('Browser storage is unavailable.'); } }}>Delete</Button></div>}
    {note && <p role="status" className="text-xs">{note}</p>}
  </div>;
}

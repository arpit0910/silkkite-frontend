import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Sidebar } from './Sidebar.js';
import { useAppStore } from '../store/useAppStore.js';
import { RequestDefinitionSchema, type Collection, type Folder } from '../contracts/index.js';

// Server rendering uses Zustand's initial snapshot; read current state for these render assertions.
vi.mock('../store/useAppStore.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../store/useAppStore.js')>();
  return { ...actual, useAppStore: Object.assign(() => actual.useAppStore.getState(), actual.useAppStore) };
});

const collection = { id: 'col', workspaceId: 'ws', name: 'Collection' } as Collection;
const folder = { id: 'folder', collectionId: 'col', parentFolderId: null, name: 'Folder' } as Folder;
const request = RequestDefinitionSchema.parse({ id: 'req', workspaceId: 'ws', collectionId: 'col', folderId: 'folder', name: 'Request', urlTemplate: 'https://example.com' });
const examples = [1, 2].map(id => ({ id: `ex-${id}`, workspaceId: 'ws', requestId: 'req', name: `Response ${id}`, statusCode: 200 }));
const original = useAppStore.getState();
afterEach(() => { useAppStore.setState(original); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.resetModules(); });

it('keeps multiple examples behind the request disclosure and respects collapsed parents', () => {
  useAppStore.setState({ activeWorkspaceId: 'ws', sidebarTab: 'collections', sidebarExpandedByWorkspace: { ws: { col: true, folder: true } } });
  const client = new QueryClient();
  const render = () => renderToStaticMarkup(<QueryClientProvider client={client}><Sidebar collections={[collection]} folders={[folder]} requests={[request]} examples={examples} environments={[]} history={[]} isLoading={false} error={null} /></QueryClientProvider>);
  let html = render();
  expect(html).toContain('Show examples for Request');
  expect(html).not.toContain('Open saved example:');
  useAppStore.getState().setSidebarExpanded('ws', current => ({ ...current, 'examples:req': true }));
  html = render();
  expect(html).toContain('Open saved example: Response 1');
  expect(html).toContain('Open saved example: Response 2');
  useAppStore.getState().setSidebarExpanded('ws', current => ({ ...current, folder: false }));
  expect(render()).not.toContain('Hide examples for Request');
  useAppStore.getState().setSidebarExpanded('ws', current => ({ ...current, col: false }));
  expect(render()).not.toContain('>Folder</span>');
  client.clear();
});

it('starts collections and folders collapsed when no saved preference exists', () => {
  useAppStore.setState({ activeWorkspaceId: 'ws', sidebarTab: 'collections', sidebarExpandedByWorkspace: {} });
  const client = new QueryClient();
  const render = () => renderToStaticMarkup(<QueryClientProvider client={client}><Sidebar collections={[collection]} folders={[folder]} requests={[request]} examples={examples} environments={[]} history={[]} isLoading={false} error={null} /></QueryClientProvider>);
  expect(render()).toContain('aria-label="Expand Collection" aria-expanded="false"');
  expect(render()).not.toContain('>Folder</span>');
  useAppStore.getState().setSidebarExpanded('ws', () => ({ col: true }));
  expect(render()).toContain('>Folder</span>');
  expect(render()).not.toContain('Show examples for Request');
  client.clear();
});

it('restores closed accordions and position after a reload without leaking workspace state', async () => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) });
  useAppStore.setState({ sidebarExpandedByWorkspace: {} });
  const store = useAppStore.getState();
  store.setSidebarExpanded('ws', () => ({ col: false, folder: false, 'examples:req': false }));
  store.setSidebarExpanded('other', () => ({ col: true }));
  store.setSidebarPosition('right');
  vi.resetModules();
  const { useAppStore: reloaded } = await import('../store/useAppStore.js');
  expect(reloaded.getState().sidebarPosition).toBe('right');
  expect(reloaded.getState().sidebarExpandedByWorkspace).toEqual({ ws: { col: false, folder: false, 'examples:req': false }, other: { col: true } });
  reloaded.getState().setSidebarPosition('left');
  expect(JSON.parse(values.get('silkkite:sidebar')!).position).toBe('left');
});

it('falls back safely for corrupt preferences and unavailable storage', async () => {
  vi.stubGlobal('localStorage', { getItem: () => '{broken', setItem: () => { throw new Error('Storage unavailable'); } });
  vi.resetModules();
  const { useAppStore: fresh } = await import('../store/useAppStore.js');
  expect(fresh.getState().sidebarPosition).toBe('left');
  expect(fresh.getState().sidebarExpandedByWorkspace).toEqual({});
  expect(() => fresh.getState().setSidebarPosition('right')).not.toThrow();
  expect(() => fresh.getState().setSidebarExpanded('ws', () => ({ col: false }))).not.toThrow();
  expect(fresh.getState().sidebarPosition).toBe('right');
});

it('renders standalone requests without a collection and offers both creation choices', () => {
  const root = RequestDefinitionSchema.parse({ id:'root', workspaceId:'ws', name:'Standalone request' });
  useAppStore.setState({ activeWorkspaceId:'ws', sidebarTab:'collections', userRole:'OWNER', sidebarSearch:'', sidebarExpandedByWorkspace:{} });
  const client = new QueryClient();
  const render = () => renderToStaticMarkup(<QueryClientProvider client={client}><Sidebar collections={[]} folders={[]} requests={[root]} environments={[]} history={[]} isLoading={false} error={null} /></QueryClientProvider>);
  expect(render()).toContain('Standalone request'); expect(render()).toContain('Add request or collection'); expect(render()).toContain('New request'); expect(render()).toContain('New collection');
  expect(render()).not.toContain('Your workspace is ready');
  useAppStore.setState({sidebarSearch:'missing'}); expect(render()).not.toContain('>Standalone request</span>');
  useAppStore.setState({sidebarSearch:'',userRole:'VIEWER'}); expect(render()).toContain('Standalone request'); expect(render()).not.toContain('Add request or collection'); expect(render()).not.toContain('Move request Standalone request');
  client.clear();
});

it('updates request location and revision without discarding unsaved tab edits', () => {
  const root = RequestDefinitionSchema.parse({ id:'root', workspaceId:'ws', name:'Standalone request', urlTemplate:'https://old.example.test' });
  useAppStore.setState({ activeWorkspaceId:'ws', openTabs:[], activeTabId:null });
  useAppStore.getState().openRequestTab(root);
  useAppStore.getState().updateActiveDraft(draft=>({...draft,urlTemplate:'https://unsaved.example.test'}));
  useAppStore.getState().syncRequestMetadata({...root,collectionId:'col',folderId:'folder',version:2});
  expect(useAppStore.getState().openTabs[0]).toMatchObject({dirty:true,savedVersion:2,draft:{collectionId:'col',folderId:'folder',version:2,urlTemplate:'https://unsaved.example.test'}});
  useAppStore.getState().syncRequestMetadata({...root,collectionId:null,folderId:null,version:3});
  expect(useAppStore.getState().openTabs[0]).toMatchObject({dirty:true,savedVersion:3,draft:{collectionId:null,folderId:null,urlTemplate:'https://unsaved.example.test'}});
});

it.each(['overview','collections','environments','history','tools','monitors','mocks'] as const)('keeps the %s section when switching workspaces while scoping active resources', section => {
  const first = RequestDefinitionSchema.parse({ id:'first',workspaceId:'first-workspace',name:'First' });
  const second = RequestDefinitionSchema.parse({ id:'second',workspaceId:'second-workspace',name:'Second' });
  const openTabs = [{id:first.id,draft:first,savedVersion:1,dirty:true},{id:second.id,draft:second,savedVersion:1,dirty:false}];
  useAppStore.setState({activeWorkspaceId:'first-workspace',sidebarTab:section,openTabs,activeTabId:first.id,activeEnvironmentId:'first-environment',openCollectionTabs:['first-collection'],activeCollectionTabId:'first-collection'});
  useAppStore.getState().setActiveWorkspaceId('second-workspace');
  expect(useAppStore.getState()).toMatchObject({activeWorkspaceId:'second-workspace',sidebarTab:section,activeTabId:second.id,activeEnvironmentId:null,openCollectionTabs:[],activeCollectionTabId:null,openTabs});
  useAppStore.getState().setActiveWorkspaceId('first-workspace');
  expect(useAppStore.getState()).toMatchObject({sidebarTab:section,activeTabId:first.id,openTabs});
});

it('keeps the current selections when the same workspace is selected again', () => {
  useAppStore.setState({activeWorkspaceId:'same',sidebarTab:'environments',activeTabId:'request',activeEnvironmentId:'environment',openCollectionTabs:['collection'],activeCollectionTabId:'collection'});
  useAppStore.getState().setActiveWorkspaceId('same');
  expect(useAppStore.getState()).toMatchObject({sidebarTab:'environments',activeTabId:'request',activeEnvironmentId:'environment',openCollectionTabs:['collection'],activeCollectionTabId:'collection'});
});

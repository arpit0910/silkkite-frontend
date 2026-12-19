import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Copy, Eye, EyeOff, Inbox, Mail, MailPlus, Monitor, ShieldCheck, RefreshCw, Search, Settings2, Smartphone, Tablet, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { postpeckerApi } from '../api/client.js';
import { Button, StatusState } from '../ui/index.js';
import { useAppStore } from '../store/useAppStore.js';
import './email-sandbox.css';

type View = 'html' | 'text' | 'headers' | 'source' | 'details';
type Modal = 'create' | 'settings' | 'rename' | 'rotate' | 'delete-inbox' | 'clear' | 'delete-message' | null;
type Settings = Awaited<ReturnType<typeof postpeckerApi.emailInboxSettings>>;
const views: Array<[View, string]> = [['html','HTML preview'],['text','Plain text'],['headers','Headers'],['source','Original source'],['details','Details']];
const bytes = (n:number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n/1024).toFixed(1)} KB` : `${(n/1048576).toFixed(1)} MB`;
const addresses = (items:Array<{name:string;address:string}>) => items.map(i=>i.name?`${i.name} <${i.address}>`:i.address).join(', ');
const message = (e:unknown) => e instanceof Error ? e.message : 'The operation failed. Please try again.';

export function EmailSandbox() {
  const client=useQueryClient();
  const workspaceId=useAppStore(s=>s.activeWorkspaceId);
  const role=useAppStore(s=>s.userRole);
  const canEdit=['OWNER','ADMIN','EDITOR'].includes(role??'');
  const [selectedInbox,setSelectedInbox]=useState('');
  const [messageId,setMessageId]=useState('');
  const [query,setQuery]=useState('');
  const [search,setSearch]=useState('');
  const [offset,setOffset]=useState(0);
  const [view,setView]=useState<View>('html');
  const [device,setDevice]=useState<'desktop'|'tablet'|'mobile'>('desktop');
  const [modal,setModal]=useState<Modal>(null);
  const [modalInboxId,setModalInboxId]=useState('');
  const [modalMessageId,setModalMessageId]=useState('');
  const [name,setName]=useState('');
  const [pending,setPending]=useState(false);
  const lock=useRef(false);
  const mounted=useRef(true);
  const [error,setError]=useState('');
  const [modalError,setModalError]=useState('');
  const [notice,setNotice]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [example,setExample]=useState<'nodemailer'|'env'>('nodemailer');
  const inboxes=useQuery({queryKey:['email-inboxes',workspaceId],queryFn:()=>postpeckerApi.emailInboxes(workspaceId),enabled:!!workspaceId});
  const inboxId=inboxes.data?.some(i=>i.id===selectedInbox)?selectedInbox:inboxes.data?.[0]?.id??'';
  const inbox=inboxes.data?.find(i=>i.id===inboxId);
  const messages=useQuery({queryKey:['email-messages',inboxId,search,offset],queryFn:()=>postpeckerApi.emailInboxMessages(inboxId,search,offset),enabled:!!inboxId,refetchInterval:10000});
  const settings=useQuery({queryKey:['email-inbox-settings',inboxId],queryFn:()=>postpeckerApi.emailInboxSettings(inboxId),enabled:!!inboxId});
  const detail=useQuery({queryKey:['email-message',inboxId,messageId],queryFn:()=>postpeckerApi.emailMessage(inboxId,messageId),enabled:!!inboxId&&!!messageId,retry:false});
  const pageCount=Math.max(1,Math.ceil((messages.data?.total??0)/25));
  const page=Math.floor(offset/25)+1;
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(()=>{const t=setTimeout(()=>{setSearch(query.trim());setOffset(0);},250);return()=>clearTimeout(t);},[query]);
  useEffect(()=>{if(messages.data){const last=Math.max(0,Math.ceil(messages.data.total/25)-1)*25;if(offset>last)setOffset(last);}},[messages.data,offset]);
  useEffect(()=>{setOffset(0);setMessageId('');setShowPassword(false);},[inboxId]);
  useEffect(()=>{if(modal&&modal!=='create'&&inboxes.data&&!inboxes.data.some(i=>i.id===modalInboxId)){setModal(null);setError('This inbox was removed. Select another inbox to continue.');}},[inboxes.data,modal,modalInboxId]);
  function selectInbox(id:string){setSelectedInbox(id);setOffset(0);setMessageId('');setQuery('');setSearch('');setError('');setNotice('');}
  function open(next:Modal,target=inboxId){setModalError('');setNotice('');setShowPassword(false);setName(next==='rename'?inbox?.name??'':'');setModalInboxId(target);setModalMessageId(messageId);setModal(next);}
  function close(){if(!lock.current){setModal(null);setModalError('');setShowPassword(false);}}
  async function refresh(){await Promise.all([client.invalidateQueries({queryKey:['email-inboxes',workspaceId]}),client.invalidateQueries({queryKey:['email-messages',inboxId]}),client.invalidateQueries({queryKey:['email-inbox-settings',inboxId]})]);}
  async function submit(){
    if(lock.current||!canEdit||!modal||modal==='settings'||((modal==='create'||modal==='rename')&&!name.trim()))return;
    lock.current=true;setPending(true);setModalError('');setNotice('');const operation=modal;
    try{
      if(operation==='create'){
        const result=await postpeckerApi.createEmailInbox(name.trim(),workspaceId);if(!mounted.current)return;
        client.setQueryData(['email-inbox-settings',result.id],{...result,storageBytes:0});
        await client.invalidateQueries({queryKey:['email-inboxes',workspaceId]});if(!mounted.current)return;
        selectInbox(result.id);setModalInboxId(result.id);setModal('settings');setNotice('Inbox created. Copy its settings into your test application.');
      }else{
        if(operation==='rename')await postpeckerApi.renameEmailInbox(modalInboxId,name.trim());
        if(operation==='rotate'){const result=await postpeckerApi.rotateEmailCredentials(modalInboxId);if(!mounted.current)return;client.setQueryData<Settings>(['email-inbox-settings',modalInboxId],old=>old?{...old,...result}:old);}
        if(operation==='delete-inbox')await postpeckerApi.deleteEmailInbox(modalInboxId);
        if(operation==='clear')await postpeckerApi.clearEmailMessages(modalInboxId);
        if(operation==='delete-message')await postpeckerApi.deleteEmailMessage(modalInboxId,modalMessageId);
        if(!mounted.current)return;
        if(['delete-inbox','clear','delete-message'].includes(operation)){setMessageId('');setOffset(0);}
        if(operation==='delete-inbox')setSelectedInbox('');
        setModal(operation==='rotate'?'settings':null);
        setNotice(operation==='rotate'?'SMTP username and password replaced. Update both in your application.':operation==='rename'?'Inbox renamed.':'Deletion completed.');await refresh();
      }
    }catch(e){if(mounted.current)setModalError(message(e));}
    finally{lock.current=false;if(mounted.current)setPending(false);}
  }
  async function copy(value:string){try{await navigator.clipboard.writeText(value);if(mounted.current){setModalError('');setNotice('Copied to clipboard.');}}catch{if(mounted.current)setModalError('Clipboard access was blocked. Select and copy the text manually.');}}
  async function download(action:()=>Promise<void>){if(lock.current)return;lock.current=true;setPending(true);setError('');try{await action();}catch(e){if(mounted.current)setError(message(e));}finally{lock.current=false;if(mounted.current)setPending(false);}}
  const titles:Record<Exclude<Modal,null>,string>={create:'Create inbox',settings:'SMTP settings',rename:'Rename inbox',rotate:'Replace SMTP credentials?','delete-inbox':'Delete inbox?',clear:'Empty inbox?','delete-message':'Delete email?'};
  const confirmations:Partial<Record<Exclude<Modal,null>,string>>={rotate:'The current SMTP username and password will stop working immediately. Update both values in every connected application.','delete-inbox':`Delete “${inbox?.name}” and all messages and attachments? This cannot be undone.`,clear:`Permanently delete all emails and attachments in “${inbox?.name}”? This cannot be undone.`,'delete-message':'Permanently delete this email and its attachments? This cannot be undone.'};
  return <section className="feature-surface email-sandbox-shell" aria-label="Email testing">
    <header className="email-heading"><div className="email-heading-title"><span className="email-heading-icon" aria-hidden="true"><Inbox size={24}/></span><div><h1>Email testing</h1><p>Capture test emails in a private inbox. Nothing is delivered to real recipients.</p></div></div>{canEdit&&<Button variant="primary" onClick={()=>open('create')}><MailPlus size={16}/>Create inbox</Button>}</header>
    {!canEdit&&<p className="email-muted">Read-only access. Ask an editor or administrator to manage inboxes.</p>}
    {error&&<p role="alert" className="email-error">{error}</p>}{!modal&&notice&&<p role="status" className="email-feedback">{notice}</p>}
    <div className="email-mobile-inbox"><label htmlFor="email-inbox-select">Inbox</label><select id="email-inbox-select" value={inboxId} onChange={e=>selectInbox(e.target.value)}>{!inboxId&&<option value="">No inboxes</option>}{inboxes.data?.map(i=><option key={i.id} value={i.id}>{i.name} ({i.messageCount})</option>)}</select>{inbox&&<Button size="sm" aria-label="SMTP settings" onClick={()=>open('settings')}><Settings2 size={16}/></Button>}</div>
    <div className="email-panels" data-reader={!!messageId}>
      <aside className="email-panel email-inboxes" aria-label="Inboxes"><div className="email-panel-heading"><h2>Inboxes</h2><span className="email-count" aria-label={`${inboxes.data?.length??0} inboxes`}>{inboxes.data?.length??0}</span></div><div className="email-scroll">
        {inboxes.isPending?<p className="email-state" role="status">Loading inboxes…</p>:inboxes.isError?<QueryError text="Could not load inboxes." retry={()=>void inboxes.refetch()}/>:!inboxes.data?.length?<p className="email-state">{canEdit?'Create your first inbox to get started.':'No inboxes yet. Ask an editor to create one.'}</p>:inboxes.data.map(item=><div key={item.id} className={`email-inbox-row ${item.id===inboxId?'is-selected':''}`}><div className="email-inbox-title"><button aria-pressed={item.id===inboxId} onClick={()=>selectInbox(item.id)}><strong>{item.name}</strong><span title={item.address}>{item.address}</span></button><Button size="sm" variant="ghost" aria-label={`SMTP settings for ${item.name}`} onClick={()=>{selectInbox(item.id);open('settings',item.id);}}><Settings2 size={16}/></Button></div><span className="email-muted">{item.messageCount} {item.messageCount===1?'message':'messages'}</span><Quota used={item.storageBytes} limit={item.storageLimitBytes}/></div>)}
      </div>{inbox&&<div className="email-panel-footer"><Button size="sm" onClick={()=>open('settings')}><Settings2 size={14}/>Connection settings</Button><p><ShieldCheck size={13} aria-hidden="true"/>Private to this workspace</p></div>}</aside>
      <section className="email-panel email-messages" aria-label="Captured emails"><div className="email-panel-heading"><div><h2>{inbox?.name??'Captured emails'}</h2><p className="email-muted email-inbox-address" title={inbox?.address}>{inbox?.address}</p></div><Button size="sm" variant="ghost" aria-label="Refresh messages" disabled={!inboxId||messages.isFetching} onClick={()=>{void messages.refetch();void inboxes.refetch();}}><RefreshCw size={16} className={messages.isFetching&&inboxId?'animate-spin':''}/></Button></div>
        {inboxId&&<label className="email-search"><Search size={16}/><input aria-label="Search emails" placeholder="Sender, recipient or subject" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Clear search" onClick={()=>setQuery('')}><X size={14}/></button>}</label>}
        <div className="email-scroll">{!inboxId?<div className="email-state"><StatusState kind="empty" title="Your test inbox starts here" description={canEdit?'Create an inbox, then connect your application with its SMTP settings.':'An editor can create an inbox for your team.'} action={canEdit?<Button size="sm" onClick={()=>open('create')}>Create inbox</Button>:undefined}/></div>:messages.isPending?<p className="email-state" role="status">Loading emails…</p>:messages.isError?<QueryError text="Could not load emails." retry={()=>void messages.refetch()}/>:messages.data?.items.length?messages.data.items.map(item=><button key={item.id} className={`email-message-row ${item.id===messageId?'is-selected':''}`} aria-pressed={item.id===messageId} onClick={()=>{setMessageId(item.id);setView('html');setError('');}}><strong>{item.subject||'(no subject)'}</strong><span>{addresses(item.from)||'Unknown sender'}</span><time dateTime={item.receivedAt}>{new Date(item.receivedAt).toLocaleString()}</time></button>):<div className="email-state"><span className="email-empty-icon"><Inbox size={28} strokeWidth={1.5} aria-hidden="true"/></span><h3>{search?'No matching emails':'Waiting for your first email'}</h3><p>{search?'Try another sender, recipient or subject.':'Connect your application using this inbox’s SMTP settings. New emails appear automatically.'}</p><Button size="sm" onClick={()=>search?setQuery(''):open('settings')}>{search?'Clear search':'View SMTP settings'}</Button></div>}</div>
        {inboxId&&<div className="email-pagination"><span>{messages.data?.total??0} {(messages.data?.total??0)===1?'email':'emails'}</span><span className="email-page-number">Page {Math.min(page,pageCount)} of {pageCount}</span><div><Button size="sm" variant="ghost" disabled={!offset||messages.isFetching} onClick={()=>setOffset(Math.max(0,offset-25))}>Previous</Button><Button size="sm" variant="ghost" disabled={page>=pageCount||messages.isFetching} onClick={()=>setOffset(offset+25)}>Next</Button></div></div>}
      </section>
      <article className="email-panel email-reader" aria-label="Email reader">
        {messageId&&<div className="email-reader-back"><Button size="sm" variant="ghost" onClick={()=>setMessageId('')}><ArrowLeft size={16}/>Back to emails</Button></div>}
        {!messageId?<><div className="email-panel-heading email-reader-placeholder-heading"><h2>Message preview</h2><span className="email-muted">No message selected</span></div><div className="email-state email-reader-empty"><span className="email-reader-empty-icon"><Mail size={36} strokeWidth={1.25} aria-hidden="true"/></span><h2>{inbox?.messageCount===0?'Ready for your first test email':'See the whole message.'}</h2><p>{inbox?.messageCount===0?'Connect your application to this inbox to start inspecting the emails it sends.':'Select an email to inspect its content, headers, original source and attachments.'}</p>{inbox?.messageCount===0&&<ol className="email-start-steps"><li><span className="email-step-number" aria-hidden="true">1</span><div><strong>Connect your application</strong><span>Use this inbox’s SMTP host, port and credentials.</span></div></li><li><span className="email-step-number" aria-hidden="true">2</span><div><strong>Send a test email</strong><span>Trigger an email from your application.</span></div></li><li><span className="email-step-number" aria-hidden="true">3</span><div><strong>Inspect every detail</strong><span>Review the HTML, plain text, headers and attachments.</span></div></li></ol>}<div className="email-reader-note"><ShieldCheck size={14} aria-hidden="true"/><span>Captured emails stay in your private test inbox.</span></div></div></>:detail.isPending?<p role="status" className="email-state">Loading email…</p>:detail.isError?<QueryError text="Could not load this email. It may have been deleted." retry={()=>void detail.refetch()}/>:detail.data&&<>
          <div className="email-reader-heading"><div><h2>{detail.data.subject||'(no subject)'}</h2><p className="email-muted">{new Date(detail.data.receivedAt).toLocaleString()}</p><p className="email-muted email-addresses">From: {addresses(detail.data.from)||'Unknown sender'}<br/>To: {addresses(detail.data.to)||'—'}</p></div><div className="email-reader-actions"><Button size="sm" disabled={pending} onClick={()=>void download(()=>postpeckerApi.downloadEmailSource(inboxId,messageId))}>Original .eml</Button>{canEdit&&<Button size="sm" variant="ghost" aria-label="Delete email" disabled={pending} onClick={()=>open('delete-message')}><Trash2 size={16}/></Button>}</div></div>
          <nav className="email-content-tabs" aria-label="Email content view">{views.map(([id,label])=><Button size="sm" key={id} variant={view===id?'primary':'ghost'} aria-pressed={view===id} onClick={()=>setView(id)}>{label}{id==='details'&&detail.data.attachments.length?` (${detail.data.attachments.length})`:''}</Button>)}</nav>
          <div className="email-reader-content" key={`${messageId}:${view}`}>
            {view==='html'?detail.data.html?<><div className="email-preview-toolbar"><span>Remote images and scripts are blocked. Preview links are inactive.</span><div role="group" aria-label="Email preview device">{([['mobile',Smartphone,'Mobile · 375px'],['tablet',Tablet,'Tablet · 768px'],['desktop',Monitor,'Desktop · full width']] as const).map(([id,Icon,label])=><Button key={id} size="sm" variant={device===id?'primary':'ghost'} aria-label={label} title={label} aria-pressed={device===id} onClick={()=>setDevice(id)}><Icon size={16}/></Button>)}</div></div><div className="email-preview-canvas"><iframe title="Sandboxed email preview" sandbox="allow-same-origin" referrerPolicy="no-referrer" srcDoc={emailDocument(detail.data.html)} style={{width:device==='mobile'?375:device==='tablet'?768:'100%'}}/></div></>:<div className="email-state"><p>No HTML part in this email.</p><Button size="sm" onClick={()=>setView('text')}>Read plain text</Button></div>:view==='text'?<pre className="email-text">{detail.data.text||'(empty)'}</pre>:view==='headers'?<pre className="email-text email-code">{detail.data.headers.map(h=>h.line).join('\n')||'(no headers)'}</pre>:view==='source'?<OriginalSource key={`${inboxId}:${messageId}`} inboxId={inboxId} messageId={messageId}/>:<div className="email-details"><dl>{[['From',addresses(detail.data.from)],['To',addresses(detail.data.to)],['CC',addresses(detail.data.cc)],['SMTP envelope recipients',detail.data.envelopeRecipients.join(', ')]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd></div>)}</dl><h3>Attachments</h3>{detail.data.attachments.length?<ul>{detail.data.attachments.map(file=><li key={file.id}><span>{file.filename}<small>{bytes(file.sizeBytes)}</small></span><Button size="sm" disabled={pending} onClick={()=>void download(()=>postpeckerApi.downloadEmailAttachment(inboxId,messageId,file.id))}>Download</Button></li>)}</ul>:<p>No attachments.</p>}</div>}
          </div>
        </>}
      </article>
    </div>
    {modal&&<EmailDialog title={titles[modal]} busy={pending} onClose={close}>
      {modalError&&<p role="alert" className="email-error">{modalError}</p>}{notice&&<p role="status" className="email-feedback">{notice}</p>}
      {modal==='settings'?settings.isPending?<p role="status">Loading SMTP settings…</p>:settings.isError?<QueryError text="Could not load SMTP settings. Check your connection and retry." retry={()=>void settings.refetch()}/>:settings.data&&<>
        <p className="email-muted">{inbox?.name}. Use these settings in your test application.</p><dl className="email-settings-values">{[['SMTP host',settings.data.smtp.host],['Port',String(settings.data.smtp.port)],['Encryption',settings.data.smtp.requireStartTls?'STARTTLS required (not implicit SSL)':'Unencrypted local development connection'],['Username',settings.data.smtp.username],['Password',settings.data.password?showPassword?settings.data.password:'••••••••••••••••':'Unavailable. An editor can replace the credentials.'],['Recipient address',settings.data.address]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {settings.data.password&&<div className="email-settings-actions"><Button size="sm" onClick={()=>setShowPassword(!showPassword)}>{showPassword?<EyeOff size={14}/>:<Eye size={14}/ >}{showPassword?'Hide password':'Show password'}</Button><Button size="sm" onClick={()=>void copy(connectionText(settings.data!))}><Copy size={14}/>Copy credentials</Button></div>}
        <Quota used={settings.data.storageBytes} limit={settings.data.storageLimitBytes}/><p className="email-muted">Emails are automatically deleted after {settings.data.retentionDays} days, including their attachments.</p>
        <section className="email-setup"><h3>Connect your application</h3><label htmlFor="email-example">Setup example</label><select id="email-example" value={example} onChange={e=>setExample(e.target.value as typeof example)}><option value="nodemailer">Node.js / Nodemailer</option><option value="env">Environment variables</option></select><p className="email-muted">Set SMTP_PASSWORD to the inbox password in your application’s environment.</p><pre>{setupExample(settings.data,example)}</pre><Button size="sm" onClick={()=>void copy(setupExample(settings.data!,example))}><Copy size={14}/>Copy example</Button></section>
        {canEdit&&<section className="email-manage"><h3>Manage inbox</h3><div><Button size="sm" onClick={()=>open('rename')}>Rename</Button><Button size="sm" onClick={()=>open('rotate')}>Replace credentials</Button><Button size="sm" onClick={()=>open('clear')}>Empty inbox</Button><Button size="sm" variant="danger" onClick={()=>open('delete-inbox')}>Delete inbox</Button></div></section>}
      </>:<form onSubmit={e=>{e.preventDefault();void submit();}} aria-busy={pending}>
        {modal==='create'||modal==='rename'?<><p className="email-muted">Choose a name your team will recognize.</p><label className="email-name-label">Inbox name<input autoFocus required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Signup flow" disabled={pending}/></label></>:<p>{confirmations[modal]}</p>}
        <div className="email-dialog-actions"><Button disabled={pending} onClick={()=>modal==='rotate'?open('settings'):close()}>Cancel</Button><Button type="submit" variant={modal.startsWith('delete')||modal==='clear'?'danger':'primary'} disabled={pending||((modal==='create'||modal==='rename')&&!name.trim())}>{pending?'Working…':modal==='create'?'Create inbox':modal==='rename'?'Save name':modal==='rotate'?'Replace credentials':modal==='clear'?'Delete all emails':modal==='delete-inbox'?'Delete inbox':'Delete email'}</Button></div>
      </form>}
    </EmailDialog>}
  </section>;
}

function QueryError({text,retry}:{text:string;retry:()=>void}){return <div className="email-state"><p role="alert" className="email-error">{text}</p><Button size="sm" onClick={retry}>Retry</Button></div>;}
function Quota({used,limit}:{used:number;limit:number}){return <div className={`email-quota ${used>=limit*.8?'is-near-full':''}`}><span>{bytes(used)} of {bytes(limit)} used</span><progress aria-label="Inbox storage used" value={used} max={limit}/>{used>=limit*.8&&<p role="status">{used>=limit?'Inbox full. Delete emails to resume capture.':'Storage is nearly full. Delete unneeded emails to keep capturing.'}</p>}</div>;}
function EmailDialog({title,busy,onClose,children}:{title:string;busy:boolean;onClose:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current!;const previous=document.activeElement as HTMLElement|null;dialog.showModal();return()=>{dialog.close();if(previous?.isConnected)previous.focus();};},[]);
  useEffect(()=>{const dialog=ref.current;const target=dialog?.querySelector<HTMLElement>('input[autofocus]')??dialog?.querySelector<HTMLElement>('button');target?.focus();},[title]);
  const keepFocus=(event:KeyboardEvent<HTMLDialogElement>)=>{
    if(event.key!=='Tab')return;
    const dialog=event.currentTarget;
    const controls=[...dialog.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]')].filter(element=>element.tabIndex>=0&&!element.matches(':disabled')&&element.getClientRects().length>0);
    const first=controls[0],last=controls.at(-1);
    if(!first){event.preventDefault();dialog.focus();return;}
    if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog)){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===dialog)){event.preventDefault();first.focus();}
  };
  return <dialog ref={ref} tabIndex={-1} onKeyDown={keepFocus} className="email-dialog" aria-labelledby="email-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}} onClick={e=>{if(e.target===e.currentTarget&&!busy){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}}><div className="email-dialog-heading"><h2 id="email-dialog-title">{title}</h2><Button size="sm" variant="ghost" aria-label={`Close ${title}`} disabled={busy} onClick={onClose}><X size={18}/></Button></div>{children}</dialog>;
}
function connectionText(s:Settings){return `Host: ${s.smtp.host}\nPort: ${s.smtp.port}\nEncryption: ${s.smtp.requireStartTls?'STARTTLS required (secure: false, requireTLS: true)':'Unencrypted local development'}\nUsername: ${s.smtp.username}\nPassword: ${s.password??'(unavailable)'}\nRecipient: ${s.address}`;}
function setupExample(s:Settings,kind:'nodemailer'|'env'){
  if(kind==='env')return `SMTP_HOST=${s.smtp.host}\nSMTP_PORT=${s.smtp.port}\nSMTP_USERNAME=${s.smtp.username}\nSMTP_PASSWORD=<inbox password>\nSMTP_ENCRYPTION=${s.smtp.requireStartTls?'starttls':'none'}\n# Recipient: ${s.address}`;
  return `import nodemailer from 'nodemailer';\n\nconst transport = nodemailer.createTransport({\n  host: ${JSON.stringify(s.smtp.host)},\n  port: ${s.smtp.port},\n  secure: false,\n  requireTLS: ${s.smtp.requireStartTls},\n  auth: {\n    user: ${JSON.stringify(s.smtp.username)},\n    pass: process.env.SMTP_PASSWORD,\n  },\n});\n\nawait transport.sendMail({\n  from: 'app@example.test',\n  to: ${JSON.stringify(s.address)},\n  subject: 'Hello from my application',\n  text: 'This email stays in the test inbox.',\n});`;
}
function emailDocument(html:string){
  // A template remains inert while stripping navigation and active content, before iframe insertion.
  const template=document.createElement('template');template.innerHTML=html;
  template.content.querySelectorAll('script,iframe,frame,frameset,object,embed,meta,base,link,form,input,button,textarea,select,video,audio,source,track').forEach(node=>node.remove());
  template.content.querySelectorAll('*').forEach(node=>{
    for(const attr of [...node.attributes]){
      if(/^on/i.test(attr.name)||['srcdoc','srcset','ping','action','formaction','target'].includes(attr.name))node.removeAttribute(attr.name);
      if(['src','href','xlink:href','background','poster'].includes(attr.name)&&!(attr.name==='src'&&/^data:image\/(png|jpeg|gif|webp|avif|svg\+xml);/i.test(attr.value)))node.removeAttribute(attr.name);
    }
  });
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'"><style>body{margin:8px;font-family:Arial,sans-serif}img{max-width:100%;height:auto}</style></head><body>${template.innerHTML}</body></html>`;
}
function OriginalSource({inboxId,messageId}:{inboxId:string;messageId:string}){
  const source=useQuery({queryKey:['email-source',inboxId,messageId],queryFn:({signal})=>postpeckerApi.emailSource(inboxId,messageId,signal)});
  return source.isPending?<p role="status">Loading original source…</p>:source.isError?<QueryError text="Could not load original source." retry={()=>void source.refetch()}/>:<pre className="email-text email-code">{source.data||'(empty)'}</pre>;
}

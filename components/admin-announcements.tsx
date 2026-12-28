'use client';
import {useAdminBulk} from './admin-bulk';
import { UISearchField } from './ui/search-field';
import { UIButton } from './ui/button';
import { UIInput } from './ui/input';
import { UIDialog } from './ui/dialog';

import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {Archive,Eye,Pencil,Plus,Search,X} from 'lucide-react';
import {AdminSelect,EditorTabs} from './admin-form-controls';
import './admin-content.css';
import {AnnouncementBanner} from './announcement-banner';
import {toast} from './site-toast';
import {archiveAnnouncement,saveAnnouncement} from '@/lib/announcement-actions';
import {announcementInput,announcementLabel,stripAnnouncementTitle,appearances,audiences,displayStatus,placements,statuses,type Announcement,type AnnouncementInput,type VisibleAnnouncement} from '@/lib/announcements';

const placementLabels={website:'Website strip',dashboard:'Client dashboard',both:'Both placements'};
const audienceLabels={everyone:'Everyone',guests:'Guests only',registered:'Registered users',customers:'Customers with active purchases',owners:'Specific product owners'};
const appearanceLabels={brand:'Brand',neutral:'Neutral',success:'Success',info:'Information',warning:'Warning',critical:'Critical'};
const statusLabels={draft:'Draft',published:'Published',archived:'Archived'};
const editorTabs=['Content','Display & audience','Publishing'];
function fieldTab(field:unknown){
  if(['appearance','audience','target_product_id','show_icon','dismissible'].includes(String(field)))return editorTabs[1];
  if(['status','priority','starts_at','ends_at'].includes(String(field)))return editorTabs[2];
  return editorTabs[0];
}
type Product={id:string;title:string};
type Form=Omit<AnnouncementInput,'target_product_id'|'action_text'|'action_url'|'starts_at'|'ends_at'|'priority'>&{
  target_product_id:string;action_text:string;action_url:string;starts_at:string;ends_at:string;priority:string;
};
const empty:Form={title:'',message:'',placement:'website',appearance:'brand',audience:'everyone',target_product_id:'',action_text:'',action_url:'',show_icon:true,dismissible:true,priority:'0',status:'draft',starts_at:'',ends_at:''};
const dateLocal=(raw:string|null)=>{
  if(!raw)return '';
  const d=new Date(raw);
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
};
const formatDate=(value:string|null)=>value?new Date(value).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'})+' UTC':'—';
function fromRow(r:Announcement):Form{
  return {title:r.placement==='website'?'':r.title,message:r.message,placement:r.placement,appearance:r.appearance,audience:r.audience,
    target_product_id:r.target_product_id??'',action_text:r.action_text??'',action_url:r.action_url??'',
    show_icon:r.show_icon,dismissible:r.dismissible,priority:String(r.priority),status:r.status,
    starts_at:dateLocal(r.starts_at),ends_at:dateLocal(r.ends_at)};
}
function toInput(f:Form):AnnouncementInput{
  return {...f,title:f.placement==='website'?stripAnnouncementTitle(f.message):f.title,target_product_id:f.audience==='owners'?f.target_product_id||null:null,
    action_text:f.action_text.trim()||null,action_url:f.action_url.trim()||null,priority:Number(f.priority),
    starts_at:f.starts_at?new Date(f.starts_at).toISOString():null,
    ends_at:f.ends_at?new Date(f.ends_at).toISOString():null};
}

export function AdminAnnouncements({rows,products,initialTime}:{rows:Announcement[];products:Product[];initialTime:number}){
  const router=useRouter();
  const [q,setQ]=useState(''),[filter,setFilter]=useState('all'),[placement,setPlacement]=useState('all');
  const [editor,setEditor]=useState<Announcement|'new'|null>(null),[form,setForm]=useState<Form>(empty);
  const [busy,setBusy]=useState(false),[now,setNow]=useState(initialTime);
  const [tab,setTab]=useState(editorTabs[0]);
  const previewDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),60000);return()=>window.clearInterval(t)},[]);
  function change<K extends keyof Form>(key:K,value:Form[K]){setForm(old=>({...old,[key]:value}));}
  function edit(row:Announcement|'new'){
    setForm(row==='new'?{...empty}:fromRow(row));
    setEditor(row);setTab(editorTabs[0]);
  }
  const visible=rows.filter(r=>{
    const match=(!q.trim()||[r.title,r.message,r.audience,placementLabels[r.placement]].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
    return match&&(filter==='all'||displayStatus(r,now)===filter)
      &&(placement==='all'||r.placement===placement||r.placement==='both');
  });
  const bulk=useAdminBulk('announcements',visible.map(r=>r.id));
  async function submit(){
    if(busy)return;
    setBusy(true);
    try{
      if(!form.priority.trim()){setTab(editorTabs[2]);toast.error('Enter a priority between 0 and 100.');return;}
      if([form.starts_at,form.ends_at].some(v=>v&&!Number.isFinite(Date.parse(v)))){
        setTab(editorTabs[2]);toast.error('Enter a valid date.');return;
      }
      const payload=announcementInput.safeParse(toInput(form));
      if(!payload.success){
        const issue=payload.error.issues[0];setTab(fieldTab(issue?.path[0]));
        toast.error(issue?.message??'Invalid announcement.');return;
      }
      const r=await saveAnnouncement(payload.data,editor && editor!=='new'?editor.id:undefined,editor && editor!=='new'?editor.revision:undefined);
      if(r.error){toast.error(r.error);return;}
      toast.success(r.message??'Announcement saved.');setEditor(null);router.refresh();
    }catch{toast.error('Unable to save announcement. Check the dates and try again.');}
    finally{setBusy(false);}
  }
  async function archive(row:Announcement){
    if(busy||!window.confirm('Archive "'+announcementLabel(row)+'"? It will stop appearing on the website and dashboard.'))return;
    setBusy(true);
    try{
      const r=await archiveAnnouncement(row.id,row.revision);
      if(r.error)toast.error(r.error);
      else{toast.success(r.message??'Announcement archived.');router.refresh();}
    }catch{toast.error('Unable to archive announcement.');}
    finally{setBusy(false);}
  }
  const demo:VisibleAnnouncement={
    id:'preview',revision:'preview',title:form.placement==='website'?stripAnnouncementTitle(form.message):form.title.trim()||'Announcement title',message:form.message.trim()||'Your announcement message appears here.',
    appearance:form.appearance,action_text:form.action_text||null,action_url:form.action_url||null,
    show_icon:form.show_icon,dismissible:form.dismissible,priority:0,ends_at:null,
  };
  const isStrip=form.placement==='website';
  const limit=form.placement==='dashboard'?1000:240;
  return <div className="ann-admin">
    {editor ? <>
      <form className="content-workspace ann-editor" noValidate onSubmit={e=>{e.preventDefault();void submit()}}>
        <div className="content-form-heading ann-editor-heading">
          <h2>{editor==='new'?'Create announcement':'Edit announcement'}</h2>
          <div className="form-actions">
            <UIButton type="button" className="button secondary" onClick={()=>previewDialog.current?.showModal()}><Eye size={16}/>Preview</UIButton>
            <UIButton type="button" className="button secondary" disabled={busy} onClick={()=>setEditor(null)}>Cancel</UIButton>
            <UIButton type="submit" className="button primary" disabled={busy}>{busy?'Saving…':form.status==='draft'?'Save draft':'Save announcement'}</UIButton>
          </div>
        </div>
        <div className="ann-editor-controls">
          <div className="ann-field ann-type-field"><span>Announcement type</span><AdminSelect aria-label="Announcement type" value={form.placement} onChange={e=>{change('placement',e.target.value as Form['placement']);setTab(editorTabs[0]);}}>{placements.map(v=><option key={v} value={v}>{placementLabels[v]}</option>)}</AdminSelect></div>
          <EditorTabs tabs={editorTabs} value={tab} onChange={setTab}/>
        </div>
        {tab===editorTabs[0]&&<section className="content-card ann-editor-card">
          <h3>{isStrip?'Website strip':form.placement==='both'?'Announcement content':'Dashboard announcement'}</h3>
          <div className="ann-fields-grid">
            {!isStrip&&<label className="ann-full-field">{form.placement==='both'?'Dashboard title':'Title'}<UIInput required maxLength={120} value={form.title} onChange={e=>change('title',e.target.value)} placeholder="Winter sale"/></label>}
            <label className="ann-full-field">{isStrip?'Announcement text':form.placement==='both'?'Message (both placements)':'Message'}<textarea className={isStrip?'ann-strip-message':undefined} required rows={isStrip?2:4} maxLength={limit} value={form.message} onChange={e=>change('message',e.target.value)} placeholder={isStrip?'e.g. Winter sale is live — save 20% on every theme.':'Write your announcement.'}/><small className={`ann-count${form.message.length>limit?' ann-invalid':''}`}>{form.message.length}/{limit}</small></label>
            <label>Link text (optional)<UIInput maxLength={60} value={form.action_text} onChange={e=>change('action_text',e.target.value)} placeholder="Explore products"/></label>
            <label>Link URL (optional)<UIInput maxLength={2048} value={form.action_url} onChange={e=>change('action_url',e.target.value)} placeholder="/products or https://…"/></label>
          </div>
        </section>}
        {tab===editorTabs[1]&&<section className="content-card ann-editor-card">
          <h3>Display and audience</h3>
          <div className="ann-fields-grid">
            <div className="ann-field"><span>Appearance</span><AdminSelect aria-label="Appearance" value={form.appearance} onChange={e=>change('appearance',e.target.value as Form['appearance'])}>{appearances.map(v=><option key={v} value={v}>{appearanceLabels[v]}</option>)}</AdminSelect></div>
            <div className="ann-field"><span>Show to</span><AdminSelect aria-label="Show to" value={form.audience} onChange={e=>change('audience',e.target.value as Form['audience'])}>{audiences.map(v=><option key={v} value={v} disabled={v==='guests'&&form.placement!=='website'}>{audienceLabels[v]}{v==='guests'&&form.placement!=='website'?' (website only)':''}</option>)}</AdminSelect></div>
            {form.audience==='owners'&&<div className="ann-field ann-full-field"><span>Product</span><AdminSelect aria-label="Product" required value={form.target_product_id} onChange={e=>change('target_product_id',e.target.value)}><option value="">Select product</option>{products.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</AdminSelect></div>}
            {form.audience==='guests'&&form.placement!=='website'&&<small className="ann-help ann-invalid ann-full-field">Guests can only see the website strip. Select a different audience or announcement type.</small>}
            <label className="check-label ann-switch"><UIInput type="checkbox" checked={form.show_icon} onChange={e=>change('show_icon',e.target.checked)}/>Show announcement icon</label>
            <label className="check-label ann-switch"><UIInput type="checkbox" checked={form.dismissible} onChange={e=>change('dismissible',e.target.checked)}/>Allow dismissal</label>
          </div>
        </section>}
        {tab===editorTabs[2]&&<section className="content-card ann-editor-card">
          <h3>Publication settings</h3>
          <div className="ann-fields-grid">
            <div className="ann-field"><span>Status</span><AdminSelect aria-label="Status" value={form.status} onChange={e=>change('status',e.target.value as Form['status'])}>{statuses.map(v=><option key={v} value={v}>{statusLabels[v]}</option>)}</AdminSelect></div>
            <label>Priority<UIInput type="number" min={0} max={100} step={1} required value={form.priority} onChange={e=>change('priority',e.target.value)}/><small className="ann-help">Higher numbers display first (0–100).</small></label>
            <label>Start (optional)<UIInput type="datetime-local" value={form.starts_at} onChange={e=>change('starts_at',e.target.value)}/></label>
            <label>End (optional)<UIInput type="datetime-local" value={form.ends_at} onChange={e=>change('ends_at',e.target.value)}/></label>
            <small className="ann-help ann-full-field">Dates use your device's local time. Leave the start or end blank for immediate or indefinite publishing.</small>
          </div>
        </section>}
      </form>
      <UIDialog ref={previewDialog} className="content-dialog ann-preview-dialog" aria-labelledby="ann-preview-title">
        <div className="ann-preview-heading"><h3 id="ann-preview-title">Announcement preview</h3><UIButton type="button" className="ann-close-preview" aria-label="Close preview" onClick={()=>previewDialog.current?.close()}><X size={20}/></UIButton></div>
        {form.placement!=='dashboard'&&<div className="ann-preview"><small>Website strip</small><div className="ann-preview-frame"><AnnouncementBanner announcement={demo} surface="website" preview/></div></div>}
        {form.placement!=='website'&&<div className="ann-preview"><small>Client dashboard</small><AnnouncementBanner announcement={demo} surface="dashboard" preview/></div>}
      </UIDialog>
    </>:<>
      <div className="admin-table-tools"><h1>Announcements</h1><UIButton className="button primary" type="button" disabled={busy} onClick={()=>edit('new')}><Plus size={17}/>Create announcement</UIButton></div>
      <section className="panel catalog-table ann-list">
        <div className="catalog-tools ann-list-toolbar">
          <UISearchField className="catalog-search"><Search aria-hidden="true" size={17}/><UIInput aria-label="Search announcements" placeholder="Search announcements..." value={q} onChange={e=>setQ(e.target.value)}/></UISearchField>
          <div className="ann-filter"><AdminSelect aria-label="Filter by placement" value={placement} onChange={e=>setPlacement(e.target.value)}><option value="all">All placements</option><option value="website">Website strip</option><option value="dashboard">Client dashboard</option><option value="both">Both placements</option></AdminSelect></div>
          <div className="ann-filter"><AdminSelect aria-label="Filter by status" value={filter} onChange={e=>setFilter(e.target.value)}>{['all','active','scheduled','draft','expired','archived'].map(v=><option key={v} value={v}>{v==='all'?'All statuses':v[0].toUpperCase()+v.slice(1)}</option>)}</AdminSelect></div>
        </div>
        {bulk.toolbar}<div className="ann-table-scroll"><table className="ann-table">
          <colgroup><col style={{width:40}}/><col style={{width:'23%'}}/><col style={{width:'15%'}}/><col style={{width:'16%'}}/><col style={{width:'10%'}}/><col style={{width:'19%'}}/><col style={{width:'8%'}}/><col style={{width:'9%'}}/></colgroup>
          <thead><tr>{bulk.header}<th>Announcement</th><th>Placement</th><th>Audience</th><th>Status</th><th>Schedule</th><th>Priority</th><th>Actions</th></tr></thead>
          <tbody>
            {visible.map(r=>{const status=displayStatus(r,now);return <tr key={r.id}>{bulk.cell(r.id)}
              <td>{r.placement==='website'?<strong className="ann-ellipsis ann-strip-label" title={r.message}>{r.message}</strong>:<><strong>{r.title}</strong><small className="ann-ellipsis">{r.message}</small></>}</td>
              <td>{placementLabels[r.placement]}</td>
              <td>{r.audience==='owners'?(products.find(p=>p.id===r.target_product_id)?.title??'Product owners'):audienceLabels[r.audience]}</td>
              <td><span className={`af-status ann-status-${status}`}>{status}</span></td>
              <td><small>{r.starts_at?formatDate(r.starts_at):'Immediately'}</small><small>{r.ends_at?'Until '+formatDate(r.ends_at):'No end date'}</small></td>
              <td>{r.priority}</td>
              <td><div className="catalog-actions"><UIButton type="button" disabled={busy} className="content-action" aria-label={'Edit '+announcementLabel(r)} title="Edit" onClick={()=>edit(r)}><Pencil size={17}/></UIButton>{r.status!=='archived'&&<UIButton type="button" disabled={busy} className="content-action" title="Archive" aria-label={'Archive '+announcementLabel(r)} onClick={()=>void archive(r)}><Archive size={17}/></UIButton>}<UIButton type="button" className="content-action admin-bulk-danger" aria-label="Delete announcement" title="Delete" disabled={bulk.busy} onClick={()=>bulk.one(r.id)}>Delete</UIButton></div></td>
            </tr>})}
          </tbody>
        </table></div>{bulk.confirmation}
        {!visible.length&&<div className="ann-empty-state" role="status">{rows.length?'No matching announcements.':'No announcements yet.'}</div>}
        {rows.length>=500&&<small className="ann-help">Showing the latest 500 announcements.</small>}
      </section>
    </>}
  </div>;
}

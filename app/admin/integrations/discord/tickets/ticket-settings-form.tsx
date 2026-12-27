'use client';
import {useRef,useState,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {Ticket,Settings2,LayoutList,MessageSquare,Send} from 'lucide-react';
import {toast} from '@/components/site-toast';
import {type TicketSettings,ticketSwitches,ticketEmoji} from '@/lib/discord-ticket-settings';
import {SwitchRow} from '../ui';
import {saveTicketSettings} from './actions';
type Choice={id:string;name:string};
function Row({label,description,children}:{label:string;description?:string;children:ReactNode}){return <label className="di-setting"><span className="di-grow"><strong>{label}</strong>{description&&<small>{description}</small>}</span>{children}</label>}
function Select({name,value,options,empty='Not selected'}:{name:string;value:string;options:Choice[];empty?:string}){return <select name={name} defaultValue={value||''}><option value="">{empty}</option>{value&&!options.some(o=>o.id===value)&&<option value={value}>Unavailable ({value})</option>}{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>}
export function TicketSettingsForm({config,status,channels,categories,roles}:{config:TicketSettings;status:string;channels:Choice[];categories:Choice[];roles:Choice[]}){
 const router=useRouter(),locked=useRef(false),[busy,setBusy]=useState(false),[title,setTitle]=useState(config.panel_title),[description,setDescription]=useState(config.panel_description),[accent,setAccent]=useState(config.accent);
 async function submit(form:HTMLFormElement,intent:'save'|'publish'|'remove'){
  if(locked.current)return;
  if(intent==='remove'&&!window.confirm('Remove the public support panel? Existing tickets will remain open.'))return;
  const data=new FormData(form);locked.current=true;setBusy(true);
  try{const r=await saveTicketSettings(data,intent);if(r.error)toast.error(r.error);else{toast.success(r.message);router.refresh()}}catch{toast.error('Unable to save settings.')}finally{locked.current=false;setBusy(false)}
 }
 return <form className="di-form di-ticket-form" onSubmit={e=>{e.preventDefault();const action=(e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');void submit(e.currentTarget,action==='publish'?'publish':'save')}}>
  <fieldset className="di-fields" disabled={busy}>
   <section className="di-panel"><div className="di-row di-panel-heading"><Ticket size={21}/><div className="di-grow"><h2>Ticket configuration</h2><p>Configure independent Discord ticket channels and support access.</p></div></div>
    <div className="di-mapping"><SwitchRow name="enabled" label={ticketSwitches[0][1]} description={ticketSwitches[0][2]} checked={config.enabled}/>
    <Row label="Panel channel"><Select name="panel_channel_id" value={config.panel_channel_id} options={channels}/></Row>
    <Row label="Open tickets category"><Select name="open_category_id" value={config.open_category_id} options={categories}/></Row>
    <Row label="Closed tickets category" description="Optional. Leave closed tickets in the open category if unset."><Select name="closed_category_id" value={config.closed_category_id} options={categories} empty="Same as open tickets"/></Row>
    <Row label="Channel prefix"><input name="channel_prefix" defaultValue={config.channel_prefix} required maxLength={20} pattern="[a-z][a-z0-9-]{0,19}"/></Row>
    <Row label="Open ticket limit" description="Maximum open Discord-origin tickets per customer."><input name="max_open" type="number" min={1} max={20} required defaultValue={config.max_open}/></Row></div>
    <div className="di-event-group"><h3>Support roles</h3>{Array.from({length:5},(_,i)=><Row key={i} label={'Support role '+(i+1)}><Select name={'role_'+i} value={config.staff_role_ids[i]??''} options={roles}/></Row>)}</div>
    <p>Selected roles can read private ticket channels. Staff must have a verified linked account to reply or manage tickets. They do not gain website administrator access.</p>
   </section>
   <section className="di-panel"><div className="di-row di-panel-heading"><MessageSquare size={21}/><div className="di-grow"><h2>Support panel</h2><p>Customize the message customers see in Discord.</p></div><span className="di-status">{status}</span></div>
    <div className="di-mapping"><Row label="Panel title"><input name="panel_title" required maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></Row>
    <Row label="Panel description"><textarea name="panel_description" required rows={3} maxLength={400} value={description} onChange={e=>setDescription(e.target.value)}/></Row>
    <Row label="Accent color"><input type="color" name="accent" value={accent} onChange={e=>setAccent(e.target.value)}/></Row></div>
    <div className="di-ticket-preview" style={{borderLeftColor:accent}}><strong>{title||'Embernix Support'}</strong><p>{description}</p><div className="di-ticket-preview-select">Select a support category ▾</div></div>
    <div className="di-row di-panel-heading"><LayoutList size={20}/><h2>Ticket categories</h2></div>
    {config.categories.map(c=><div key={c.value} className="di-event-group"><h3>{c.value==='general'?'General inquiry':c.value==='technical'?'Product / technical support':c.value==='billing'?'Billing & payments':'Downloads & access'}</h3><SwitchRow name={c.value+'_enabled'} label="Available on Discord" checked={c.enabled}/><Row label="Display name"><input name={c.value+'_label'} required maxLength={70} defaultValue={c.label}/></Row><Row label="Description"><input name={c.value+'_description'} required maxLength={100} defaultValue={c.description}/></Row><Row label="Icon"><select name={c.value+'_emoji'} defaultValue={c.emoji}>{ticketEmoji.map(e=><option key={e} value={e}>{e||'No icon'}</option>)}</select></Row></div>)}
   </section>
   <section className="di-panel"><div className="di-row di-panel-heading"><Settings2 size={21}/><div className="di-grow"><h2>Permissions and behavior</h2><p>Manage Discord customer access and closed channels.</p></div></div>
    <div className="di-mapping">{ticketSwitches.slice(1).map(([key,label,description])=><SwitchRow key={key} name={key} label={label} description={description} checked={config[key]}/>)}
    <Row label="Closed channel retention" description="Hours before permanently deleting a closed Discord channel (when enabled). No new website transcript is created."><input name="retention_hours" type="number" min={1} max={720} required defaultValue={config.retention_hours}/></Row></div>
   </section>
  </fieldset>
  <div className="di-actions di-ticket-actions"><button className="button secondary" type="button" disabled={busy||status==='Not published'} onClick={e=>{if(e.currentTarget.form)void submit(e.currentTarget.form,'remove')}}>Remove panel</button><button className="button secondary" type="submit" value="save" disabled={busy}>Save changes</button><button className="di-button" type="submit" value="publish" disabled={busy}><Send size={15}/>{busy?'Saving…':'Save & publish'}</button></div>
 </form>
}

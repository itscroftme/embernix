'use client';
import {useRef,useState,useEffect,useId} from 'react';
import {useRouter} from 'next/navigation';
import {Trash2,X} from 'lucide-react';
import {manageAdminRecords} from '@/lib/admin-management';
import {managementActions,managementLimit,type ManagedKind,type ManagementAction} from '@/lib/admin-management-policy';
import {toast} from './site-toast';
import {UIButton} from './ui/button';
import {UIDialog} from './ui/dialog';
import './admin-bulk.css';

export function useAdminBulk(kind:ManagedKind|null,visibleIds:string[],returnTo?:string,recordLabels?:Record<string,string>){
 const ids=visibleIds.filter(Boolean),scope=kind+':'+ids.join(',');
 const [selection,setSelection]=useState<{scope:string;ids:string[]}>({scope:'',ids:[]});
 const [request,setRequest]=useState<{action:ManagementAction;ids:string[]}|null>(null);
 const [busy,setBusy]=useState(false),[feedback,setFeedback]=useState<string[]>([]);
 const dialog=useRef<HTMLDialogElement>(null),titleId=useId();
 const router=useRouter(),selected=selection.scope===scope?selection.ids:[];
 const update=(next:string[])=>setSelection({scope,ids:next.slice(0,managementLimit)});
 const first=ids.slice(0,managementLimit);
 const all=first.length>0&&first.every(id=>selected.includes(id));
 useEffect(()=>{if(request&&!dialog.current?.open)dialog.current?.showModal();},[request]);
 const one=(id:string,action:ManagementAction='delete')=>{if(kind&&!busy){setFeedback([]);setRequest({ids:[id],action});}};
 const close=()=>{if(!busy){dialog.current?.close();setRequest(null);}};
 const actionLabel=(action:ManagementAction)=>kind==='ticket_history'&&action==='hide'?'Remove history':action[0].toUpperCase()+action.slice(1);
 const noun=kind==='tickets'||kind==='ticket_history'?'ticket':'record';
 const header=kind?<th className="admin-bulk-check"><input type="checkbox" aria-label={ids.length>managementLimit?'Select first 100 visible records':'Select all visible records'} checked={all} ref={e=>{if(e)e.indeterminate=selected.length>0&&!all;}} disabled={busy||!ids.length} onChange={()=>update(all?[]:first)}/></th>:null;
 const cell=(id:string)=>kind?<td className="admin-bulk-check"><input type="checkbox" aria-label={'Select '+(recordLabels?.[id]??id)} checked={selected.includes(id)} disabled={!ids.includes(id)||busy||(!selected.includes(id)&&selected.length>=managementLimit)} onChange={()=>update(selected.includes(id)?selected.filter(x=>x!==id):[...selected,id])}/></td>:null;
 const toolbar=kind?<>{selected.length>0&&<div className="admin-bulk-bar"><strong>{selected.length} selected</strong><UIButton type="button" className="admin-bulk-clear" aria-label="Clear selection" disabled={busy} onClick={()=>update([])}><X size={16}/></UIButton><div className="admin-bulk-actions">{managementActions[kind].map(action=><UIButton key={action} type="button" className={action==='delete'?'button secondary admin-bulk-danger':'button secondary'} disabled={busy} onClick={()=>{setFeedback([]);setRequest({action,ids:[...selected]});}}>{action==='delete'&&<Trash2 size={15}/>} {actionLabel(action)}</UIButton>)}</div></div>}{feedback.length>0&&<div className="admin-bulk-feedback" role="status">{feedback.map((s,i)=><p key={i}>{s}</p>)}</div>}</>:null;
 const confirmation=kind&&request?<UIDialog ref={dialog} className="admin-bulk-dialog" onCancel={e=>{e.preventDefault();close();}} aria-labelledby={titleId}>
  <h2 id={titleId}>{kind==='ticket_history'?`Remove ${request.ids.length} historical ticket${request.ids.length===1?'':'s'}?`:`${actionLabel(request.action)} ${request.ids.length} ${noun}${request.ids.length===1?'':'s'}?`}</h2>
  <p>{kind==='ticket_history'?'Remove these historical snapshots from the website. Their Discord channels and conversations are unchanged.':request.action==='delete'?'This permanently deletes the selected eligible records.':'This applies the selected action to the selected records.'}</p>
  {request.action==='delete'&&kind==='tickets'&&<p>Messages and website records will be deleted. Discord channels are not modified.</p>}
  {request.action==='delete'&&['products','releases','addons','blog_posts'].includes(kind)&&<p>Stored product and content files are retained for separately verified cleanup.</p>}
  {feedback.length>0&&<p role="alert">{feedback.join(" ")}</p>}
  <div className="form-actions"><UIButton type="button" className="button secondary" disabled={busy} onClick={close}>Cancel</UIButton><UIButton type="button" className={'button primary '+(request.action==='delete'?'admin-bulk-danger-fill':'')} disabled={busy} onClick={async()=>{
   if(busy)return;setBusy(true);
   try{
    const r=await manageAdminRecords(kind,request.action,request.ids);
    if(r.error){toast.error(r.error);setFeedback([r.error]);return;}
    const results=r.results??[],passed=results.filter(x=>x.ok),failed=results.filter(x=>!x.ok);
    const msgs=[...failed.map(x=>(recordLabels?.[x.id]??x.id)+': '+(x.error||'Failed')), ...(r.warning?[r.warning]:[])];
    setFeedback(msgs);update(failed.map(x=>x.id));dialog.current?.close();setRequest(null);
    if(passed.length)toast.success(passed.length+' completed');
    if(failed.length||r.warning)toast.error(failed.length?failed.length+' blocked or failed':r.warning!);
    if(returnTo&&passed.length===request.ids.length&&(request.action==='delete'||kind==='ticket_history'))router.push(returnTo);
    router.refresh();
   }catch{setFeedback(['Unable to confirm result. Refresh before retrying.']);toast.error('Unable to confirm result. Refresh before retrying.');}
   finally{setBusy(false);}
  }}>{busy?'Working…':(kind==='ticket_history'?'Remove history':'Confirm '+request.action)}</UIButton></div>
 </UIDialog>:null;
 return {header,cell,toolbar,confirmation,one,busy};
}

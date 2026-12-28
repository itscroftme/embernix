'use client';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';

import {TicketEditor} from './ticket-editor';
import {useState,useRef} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Send,Paperclip,X,LoaderCircle} from 'lucide-react';
import {createTicket,replyTicket,changeTicketStatus,claimTicket} from '@/lib/ticket-actions';
import {ticketCategories} from '@/lib/tickets';
import {toast} from '@/components/site-toast';
export function CreateTicketForm(){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const router=useRouter();
 return <form className="panel form-stack ticket-create" onSubmit={async e=>{e.preventDefault();if(busy)return;setError('');setBusy(true);const f=new FormData(e.currentTarget);try{const r=await createTicket(f);if(r.error)setError(r.error);else if(r.id){toast.success('Support ticket created');router.push('/account/tickets/'+r.id);router.refresh()}}catch{setError('Unable to submit your ticket. Please try again.')}finally{setBusy(false)}}}>
  <div className="ei-form-grid"><label>Subject<UIInput name="subject" required minLength={3} maxLength={120} placeholder="Enter a short subject"/></label>
  <label>Category<select name="category" required defaultValue=""><option value="" disabled>Select a category</option>{ticketCategories.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label></div>
  <div>Message<TicketEditor/></div>
  <small>Do not include passwords, payment card details or API keys.</small>
  {error&&<p className="form-message error" role="alert">{error}</p>}
  <div className="form-actions"><Link className="button secondary" href="/account/tickets">Cancel</Link><UIButton className="button primary" disabled={busy}>{busy?'Creating…':'Create ticket'}</UIButton></div>
 </form>
}
export function TicketReplyForm({id,staff,attachmentsEnabled=false}:{id:string;staff:boolean;attachmentsEnabled?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[filename,setFilename]=useState('');
 const router=useRouter();const [revision,setRevision]=useState(0);const fileRef=useRef<HTMLInputElement>(null);
 return <form className="panel form-stack ticket-reply" onSubmit={async e=>{
  e.preventDefault();if(busy)return;const form=e.currentTarget,f=new FormData(form);setBusy(true);setError('');
  try{const r=await replyTicket(id,staff,f);if(r.error)setError(r.error);else{form.reset();setFilename('');setRevision(v=>v+1);toast.success('Reply sent');router.refresh()}}
  catch{setError('Unable to send your reply. Please try again.')}finally{setBusy(false)}
 }}>
  <TicketEditor key={revision} reply/>
  {error&&<p className="form-message error" role="alert">{error}</p>}
  <div className="tc-composer-actions"><div className="tc-attach-group">{attachmentsEnabled&&<>
   <input ref={fileRef} hidden name="attachment" type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file&&file.size>2*1024*1024){e.target.value='';setFilename('');setError('Screenshot must be no larger than 2 MB.');return;}setError('');setFilename(file?.name??'')}}/>
   <UIButton type="button" className="button secondary" title="Attach PNG, JPEG or WebP, up to 2 MB" disabled={busy} onClick={()=>fileRef.current?.click()}><Paperclip size={16}/> Attach</UIButton>
   {filename&&<><span className="tc-attach-name" title={filename}>{filename}</span><UIButton type="button" className="text-link" aria-label="Remove attachment" disabled={busy} onClick={()=>{if(fileRef.current)fileRef.current.value='';setFilename('')}}><X size={15}/></UIButton></>}
  </>}</div>
  <UIButton className="button primary" disabled={busy}>{busy?<LoaderCircle size={16} className="tc-spinner"/>:<Send size={16}/>} {busy?'Sending…':'Send reply'}</UIButton></div>
 </form>
}
export function TicketStatusAction({id,staff,closed}:{id:string;staff:boolean;closed:boolean}){
 const [busy,setBusy]=useState(false);const router=useRouter();
 return <UIButton className="button secondary" disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{const r=await changeTicketStatus(id,staff,closed?'open':'closed');if(r.error)toast.error(r.error);else{toast.success(closed?'Ticket reopened':'Ticket closed');router.refresh()}}catch{toast.error('Unable to update ticket.')}finally{setBusy(false)}}}>{busy?'Updating…':closed?'Reopen ticket':'Close ticket'}</UIButton>
}

export function TicketClaimAction({id,claimed}:{id:string;claimed:boolean}){const [busy,setBusy]=useState(false);const router=useRouter();return <UIButton className="button secondary" disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{const r=await claimTicket(id,!claimed);if(r.error)toast.error(r.error);else{toast.success(claimed?'Ticket unclaimed':'Ticket claimed');router.refresh()}}catch{toast.error('Unable to update assignment.')}finally{setBusy(false)}}}>{busy?'Updating…':claimed?'Unclaim ticket':'Claim ticket'}</UIButton>}

'use client';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';

import {TicketEditor} from './ticket-editor';
import {useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Send,Paperclip} from 'lucide-react';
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
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const router=useRouter();const [revision,setRevision]=useState(0);
 return <form className="panel form-stack ticket-reply" onSubmit={async e=>{e.preventDefault();if(busy)return;const form=e.currentTarget,f=new FormData(form);setBusy(true);setError('');try{const r=await replyTicket(id,staff,f);if(r.error)setError(r.error);else{form.reset();setRevision(v=>v+1);toast.success('Reply sent');router.refresh()}}catch{setError('Unable to send your reply. Please try again.')}finally{setBusy(false)}}}><TicketEditor key={revision} reply/>{attachmentsEnabled&&<label className="ticket-file-input"><Paperclip size={16}/> Attach screenshot (optional)<UIInput name="attachment" type="file" accept="image/png,image/jpeg,image/webp"/><small>PNG, JPEG or WebP · up to 2 MB</small></label>}{error&&<p className="form-message error" role="alert">{error}</p>}<div className="form-actions"><UIButton className="button primary" disabled={busy}><Send size={16}/>{busy?'Sending…':'Send reply'}</UIButton></div></form>
}
export function TicketStatusAction({id,staff,closed}:{id:string;staff:boolean;closed:boolean}){
 const [busy,setBusy]=useState(false);const router=useRouter();
 return <UIButton className="button secondary" disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{const r=await changeTicketStatus(id,staff,closed?'open':'closed');if(r.error)toast.error(r.error);else{toast.success(closed?'Ticket reopened':'Ticket closed');router.refresh()}}catch{toast.error('Unable to update ticket.')}finally{setBusy(false)}}}>{busy?'Updating…':closed?'Reopen ticket':'Close ticket'}</UIButton>
}

export function TicketClaimAction({id,claimed}:{id:string;claimed:boolean}){const [busy,setBusy]=useState(false);const router=useRouter();return <UIButton className="button secondary" disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{const r=await claimTicket(id,!claimed);if(r.error)toast.error(r.error);else{toast.success(claimed?'Ticket unclaimed':'Ticket claimed');router.refresh()}}catch{toast.error('Unable to update assignment.')}finally{setBusy(false)}}}>{busy?'Updating…':claimed?'Unclaim ticket':'Claim ticket'}</UIButton>}

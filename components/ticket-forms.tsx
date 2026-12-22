'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {Send} from 'lucide-react';
import {createTicket,replyTicket,changeTicketStatus} from '@/lib/ticket-actions';
import {ticketCategories} from '@/lib/tickets';
import {toast} from 'sonner';
export function CreateTicketForm(){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const router=useRouter();
 return <form className="panel form-stack ticket-create" onSubmit={async e=>{e.preventDefault();if(busy)return;setError('');setBusy(true);const f=new FormData(e.currentTarget);try{const r=await createTicket(f);if(r.error)setError(r.error);else if(r.id){toast.success('Support ticket created');router.push('/account/tickets/'+r.id);router.refresh()}}catch{setError('Unable to submit your ticket. Please try again.')}finally{setBusy(false)}}}>
  <label>Subject<input name="subject" required minLength={3} maxLength={120} placeholder="Enter a short subject"/></label>
  <label>Category<select name="category" required defaultValue=""><option value="" disabled>Select a category</option>{ticketCategories.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
  <label>Message<textarea name="body" required maxLength={5000} rows={7} placeholder="Describe your question or issue"/></label>
  <small>Do not include passwords, payment card details or API keys.</small>
  {error&&<p className="form-message error" role="alert">{error}</p>}
  <div className="form-actions"><Link className="button secondary" href="/account/tickets">Cancel</Link><button className="button primary" disabled={busy}>{busy?'Creating…':'Create ticket'}</button></div>
 </form>
}
export function TicketReplyForm({id,staff}:{id:string;staff:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');const router=useRouter();
 return <form className="panel form-stack ticket-reply" onSubmit={async e=>{e.preventDefault();if(busy)return;const form=e.currentTarget,f=new FormData(form);setBusy(true);setError('');try{const r=await replyTicket(id,staff,f);if(r.error)setError(r.error);else{form.reset();toast.success('Reply sent');router.refresh()}}catch{setError('Unable to send your reply. Please try again.')}finally{setBusy(false)}}}><label>Reply<textarea name="body" rows={4} required maxLength={5000} placeholder="Write your reply…"/></label>{error&&<p className="form-message error" role="alert">{error}</p>}<div className="form-actions"><button className="button primary" disabled={busy}><Send size={16}/>{busy?'Sending…':'Send reply'}</button></div></form>
}
export function TicketStatusAction({id,staff,closed}:{id:string;staff:boolean;closed:boolean}){
 const [busy,setBusy]=useState(false);const router=useRouter();
 return <button className="button secondary" disabled={busy} onClick={async()=>{if(busy)return;setBusy(true);try{const r=await changeTicketStatus(id,staff,closed?'open':'closed');if(r.error)toast.error(r.error);else{toast.success(closed?'Ticket reopened':'Ticket closed');router.refresh()}}catch{toast.error('Unable to update ticket.')}finally{setBusy(false)}}}>{busy?'Updating…':closed?'Reopen ticket':'Close ticket'}</button>
}

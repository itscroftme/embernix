'use server';
import {configured,db,currentUser} from './supabase';
import {revalidatePath} from 'next/cache';
import {validTicketBody} from './ticket-rich';
import {z} from 'zod';
import {ticketCategories} from './tickets';
import {discordAdmin} from './discord-oauth';
import {inspectImage,MAX_TICKET_ATTACHMENT} from './ticket-attachment';
import {randomUUID} from 'node:crypto';
type Result={error?:string;id?:string};
const errorMessages:Record<string,string>={
 'Verified email required':'Verify your email before using support.',
 'Ticket unavailable':'Ticket unavailable.',
 'Ticket is closed':'Reopen the ticket before replying.',
 'Invalid ticket details':'Check your subject, category and message.',
 'Invalid message':'Enter a message between 1 and 5,000 characters.',
 'Invalid ticket status':'This ticket status has changed. Refresh and try again.',
 'Ticket creation limit reached':'You have created too many tickets recently. Try again later.',
 'Reply limit reached':'Please wait a moment before sending another reply.'
};
const safeError=(message:string)=>errorMessages[message]??'Unable to complete the support request. Please try again.';
const bodySchema=z.string().trim().min(1).max(5000).refine(validTicketBody);
const idSchema=z.uuid();
function refreshTickets(id:string){revalidatePath('/account/tickets');revalidatePath('/account/tickets/'+id);revalidatePath('/admin/tickets');revalidatePath('/admin/tickets/'+id);revalidatePath('/','layout')}
export async function createTicket(form:FormData):Promise<Result>{
 if(!configured()||!await currentUser())return {error:'Sign in to create a ticket.'};
 const parsed=z.object({subject:z.string().trim().min(3).max(120).refine(v=>!/[\u0000-\u001f\u007f]/.test(v)),category:z.string().refine(v=>ticketCategories.some(c=>c.value===v)),body:bodySchema}).safeParse({subject:form.get('subject'),category:form.get('category'),body:form.get('body')});
 if(!parsed.success)return {error:'Enter a valid subject, category and message.'};
 const s=await db();const {data,error}=await s.rpc('create_support_ticket',{p_subject:parsed.data.subject,p_category:parsed.data.category,p_body:parsed.data.body});
 if(error||typeof data!=='string')return {error:safeError(error?.message??'')};
 refreshTickets(data);return {id:data};
}
export async function replyTicket(id:string,staff:boolean,form:FormData):Promise<Result>{
 const user=await currentUser();
 if(!configured()||!user?.email_confirmed_at)return {error:'Sign in with a verified account to reply.'};
 const file=form.get('attachment'),hasFile=file instanceof File&&file.size>0;
 const raw=form.get('body');
 const parsed=bodySchema.safeParse(hasFile&&raw===''?'Screenshot attached.':raw);
 if(!idSchema.safeParse(id).success||typeof staff!=='boolean'||!parsed.success)return {error:'Enter a valid message.'};
 const s=await db();
 if(hasFile){
  if(file.size>MAX_TICKET_ATTACHMENT)return {error:'Screenshot must be no larger than 2 MB.'};
  const {data:ticket}=await s.from('support_tickets').select('user_id,status,source').eq('id',id).maybeSingle();
  if(!ticket||ticket.source!=='website'||ticket.status==='closed')return {error:'Ticket unavailable or closed.'};
  if(staff){const {data:profile}=await s.from('profiles').select('role').eq('id',user.id).maybeSingle();if(profile?.role!=='admin')return {error:'Ticket unavailable.'}}
  else if(ticket.user_id!==user.id)return {error:'Ticket unavailable.'};
  const {data:enabled}=await s.rpc('ticket_setting_enabled',{p_setting:'attachments'});
  if(!enabled)return {error:'Screenshot attachments are disabled.'};
  const bytes=new Uint8Array(await file.arrayBuffer());
  let info;try{info=inspectImage(bytes,file.name)}catch(e){return {error:e instanceof Error?e.message:'Invalid screenshot.'}}
  const path=id+'/web/'+user.id+'/'+randomUUID()+'.'+info.ext;
  const storage=discordAdmin().storage.from('support-attachments');
  const uploaded=await storage.upload(path,bytes,{contentType:info.mime,upsert:false});
  if(uploaded.error)return {error:'Unable to upload screenshot.'};
  const {error}=await s.rpc('reply_support_ticket_attachment',{p_ticket:id,p_body:parsed.data,p_staff:staff,p_path:path,p_filename:info.filename,p_mime:info.mime,p_size:bytes.length});
  if(error){
   // Only remove after a confirmed SQL rejection; leave uncertain requests intact.
   if(error.code==='P0001'||error.code==='23514'||error.code==='23505')await storage.remove([path]);
   return {error:safeError(error.message)};
  }
 }else{
  const {error}=await s.rpc('reply_support_ticket',{p_ticket:id,p_body:parsed.data,p_staff:staff});
  if(error)return {error:safeError(error.message)};
 }
 refreshTickets(id);return {};
}
export async function claimTicket(id:string,claim:boolean):Promise<Result>{
 const user=await currentUser();if(!user?.email_confirmed_at||!idSchema.safeParse(id).success||typeof claim!=='boolean')return {error:'Invalid ticket request.'};
 const s=await db();const {error}=await s.rpc('claim_support_ticket',{p_ticket:id,p_claim:claim});
 if(error)return {error:error.message==='Ticket already claimed'?'This ticket is already claimed.':safeError(error.message)};
 refreshTickets(id);return {};
}
export async function changeTicketStatus(id:string,staff:boolean,status:'open'|'closed'):Promise<Result>{
 if(!configured()||!await currentUser())return {error:'Sign in to manage your ticket.'};
 if(!idSchema.safeParse(id).success||typeof staff!=='boolean'||!['open','closed'].includes(status))return {error:'Invalid ticket request.'};
 const s=await db();const {error}=await s.rpc('set_support_ticket_status',{p_ticket:id,p_status:status,p_staff:staff});
 if(error)return {error:safeError(error.message)};
 refreshTickets(id);return {};
}

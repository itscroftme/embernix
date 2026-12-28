import {currentUser,db} from '@/lib/supabase';
import {z} from 'zod';
import {ticketRich} from '@/lib/ticket-rich';
import type {RichNode} from '@/lib/rich-content';
import {ticketLabel,ticketDate} from '@/lib/tickets';
const textOf=(n:RichNode):string=>n.type==='hardBreak'?'\n':(n.text??'')+(n.content??[]).map(textOf).join(['doc','bulletList','orderedList','listItem','blockquote'].includes(n.type)?'\n':'');
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!z.uuid().safeParse(id).success||!await currentUser())return new Response('Not found',{status:404});
 const s=await db();
 // Access to the ticket, messages and attachment metadata is enforced by RLS.
 const {data:ticket,error}=await s.from('support_tickets').select('id,ticket_number,subject,category,source,created_at').eq('id',id).maybeSingle();
 if(error||!ticket)return new Response('Not found',{status:404});
 const {count,error:countError}=await s.from('support_ticket_messages').select('id',{count:'exact',head:true}).eq('ticket_id',id);
 if(countError||count===null)return new Response('Unable to load transcript',{status:503});
 if(count>2000)return new Response('Transcript exceeds the 2,000-message export limit.',{status:413});
 const lines=[`Embernix – ticket ${ticketLabel(ticket.ticket_number)}`,ticket.subject,`Created: ${ticketDate(ticket.created_at)}`,''];
 for(let offset=0;offset<count;offset+=200){
  const {data,error}=await s.from('support_ticket_messages').select('message_number,author_role,body,created_at,attachments:support_ticket_attachments(filename)').eq('ticket_id',id).order('message_number',{ascending:true}).range(offset,offset+199);
  if(error||!data)return new Response('Unable to load transcript',{status:503});
  for(const m of data){
   const doc=ticketRich(m.body);
   lines.push(`[${ticketDate(m.created_at)}] ${m.author_role==='admin'?'Embernix Support':'Customer'}`,doc?textOf(doc):m.body);
   for(const a of m.attachments??[])lines.push('Attachment: '+a.filename);
   lines.push('');
  }
 }
 return new Response(lines.join('\n'),{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':`attachment; filename="embernix-ticket-${ticket.ticket_number}.txt"`,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}

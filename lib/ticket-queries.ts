import 'server-only';
import {configured,currentUser,db} from './supabase';
import {requireAdmin} from './actions';
import {notFound,redirect} from 'next/navigation';
import {z} from 'zod';
import {ticketPage,ticketStatuses,type TicketQuery,type SupportTicket,type TicketMessage} from './tickets';
export const ticketBase=(staff:boolean)=>staff?'/admin/tickets':'/account/tickets';
export async function ticketSession(staff:boolean){
 if(!configured())return null;
 if(staff){
  const a=await requireAdmin();
  if(!a)notFound();
  return a;
 }
 const user=await currentUser();
 if(!user)redirect('/sign-in?next=/account/tickets');
 return {user,s:await db()};
}
const columns='id,ticket_number,user_id,source,discord_creator_name,assigned_to,assigned_name,subject,category,status,created_at,updated_at,customer:profiles!support_tickets_user_id_fkey(username)';
export async function listTickets(staff:boolean,params:TicketQuery){
 const session=await ticketSession(staff);
 if(!session)return null;
 const q=typeof params.q==='string'?params.q.trim().slice(0,120):'';
 const status=params.status==='history'?'history':typeof params.status==='string'&&ticketStatuses.some(s=>s===params.status)?params.status:'all';
 const page=ticketPage(params.page),pageSize=20;
 let query=session.s.from('support_tickets').select(columns,{count:'exact'});
 if(!staff)query=query.eq('user_id',session.user.id);
 if(status==='history')query=query.eq('source','discord').eq('discord_history_visible',true);
 else {query=query.eq('source','website');if(status!=='all')query=query.eq('status',status);}
 if(q){
  const n=q.replace(/^#/,'');
  if(/^\d{1,10}$/.test(n)&&Number(n)<=2147483647)query=query.eq('ticket_number',Number(n));
  else query=query.ilike('subject','%'+q.replace(/[\\%_]/g,v=>'\\'+v)+'%');
 }
 const {data,count,error}=await query.order('updated_at',{ascending:false}).order('id',{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
 const pageCount=Math.max(1,Math.ceil((count??0)/pageSize));
 if(page>pageCount&&(count!==null||error?.code==='PGRST103')){
  const next=new URLSearchParams();if(q)next.set('q',q);if(status!=='all')next.set('status',status);next.set('page',String(pageCount));
  redirect(ticketBase(staff)+'?'+next);
 }
 return {tickets:(data??[]) as unknown as SupportTicket[],count:count??0,page,pageCount,status,q,error:error?.message??null};
}
export async function getTicket(staff:boolean,id:string,rawPage:unknown){
 if(!z.uuid().safeParse(id).success)notFound();
 const session=await ticketSession(staff);if(!session)return null;
 let query=session.s.from('support_tickets').select(columns).eq('id',id);
 if(!staff)query=query.eq('user_id',session.user.id);
 const {data,error}=await query.maybeSingle();
 if(error)throw new Error('Unable to load support ticket.');
 if(!data)notFound();
 const page=ticketPage(rawPage),pageSize=50;
 const msgs=await session.s.from('support_ticket_messages').select('id,message_number,ticket_id,author_id,author_role,body,created_at,attachments:support_ticket_attachments(id,filename,byte_size,mime_type)',{count:'exact'}).eq('ticket_id',id).order('message_number',{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
 const pageCount=Math.max(1,Math.ceil((msgs.count??0)/pageSize));
 if(page>pageCount&&(msgs.count!==null||msgs.error?.code==='PGRST103'))redirect(ticketBase(staff)+'/'+id+'?page='+pageCount);
 if(msgs.error)throw new Error('Unable to load ticket messages.');
 const {data:attachmentsEnabled}=await session.s.rpc('ticket_setting_enabled',{p_setting:'attachments'});
 return {ticket:data as unknown as SupportTicket,messages:(msgs.data??[]).map(m=>({...m,attachments:Array.isArray(m.attachments)?m.attachments:m.attachments?[m.attachments]:[]} as unknown as TicketMessage)).reverse(),page,pageCount,attachmentsEnabled:data.source==='website'&&attachmentsEnabled===true};
}

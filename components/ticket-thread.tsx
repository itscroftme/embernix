import {UserAvatar} from './user-avatar';
import Link from 'next/link';
import {ArrowLeft,ChevronLeft,ChevronRight,Download,MessagesSquare,Lock,Archive} from 'lucide-react';
import {getTicket,ticketBase} from '@/lib/ticket-queries';
import {categoryLabel,ticketDate,ticketLabel,ticketCustomerLabel} from '@/lib/tickets';
import {TicketStatusBadge} from './ticket-list';
import {TicketReplyForm,TicketStatusAction,TicketClaimAction} from './ticket-forms';
import {TicketScroll} from './ticket-scroll';
import {ticketRich} from '@/lib/ticket-rich';
import {RichRender} from './rich-render';
import {TicketAttachments} from './ticket-attachments';
import {AdminTicketDelete} from './admin-ticket-table';
import './ticket-conversation.css';

export async function TicketThread({id,staff=false,page}:{id:string;staff?:boolean;page?:unknown}){
 const data=await getTicket(staff,id,page);
 if(!data)return <div className="panel empty">Connect Supabase to view your ticket.</div>;
 const {ticket,messages,page:currentPage,pageCount,attachmentsEnabled}=data;
 const base=ticketBase(staff),url=base+'/'+id,history=ticket.source==='discord',closed=ticket.status==='closed',customer=ticketCustomerLabel(ticket);
 const back=base+(history?'?status=history':'');
 return <div className="tc-page">
  <header className="tc-heading">
   <div className="tc-heading-main">
    <Link className="tc-back" href={back}><ArrowLeft size={16}/> Back to tickets</Link>
    <div className="tc-title"><h1>{ticket.subject}</h1>{history?<span className="tc-history-badge">Discord history</span>:<TicketStatusBadge status={ticket.status}/>}</div>
    <p className="tc-meta">{ticketLabel(ticket.ticket_number)} <span>·</span> {categoryLabel(ticket.category)}</p>
   </div>
   <a className="button secondary tc-export" href={'/api/tickets/'+id+'/transcript'}><Download size={16}/> Transcript</a>
  </header>
  <div className="tc-layout">
   <section className="tc-conversation" aria-label="Conversation">
    <div className="tc-conversation-head"><MessagesSquare size={18}/><h2>Conversation</h2></div>
    {pageCount>1&&<nav className="tc-pagination" aria-label="Conversation pages">{currentPage<pageCount&&<Link className="button secondary" href={url+'?page='+(currentPage+1)}><ChevronLeft size={16}/> Older</Link>}<small>Page {currentPage} of {pageCount}</small>{currentPage>1&&<Link className="button secondary" href={url+'?page='+(currentPage-1)}>Newer <ChevronRight size={16}/></Link>}</nav>}
    <TicketScroll key={currentPage} latest={currentPage===1} revision={messages.at(-1)?.id||''}>
     {messages.length===0&&<p className="tc-empty">No messages.</p>}
     {messages.map((m,i)=>{
      const isStaff=m.author_role==='admin',doc=ticketRich(m.body),name=isStaff?'Embernix Support':customer;
      const day=new Date(m.created_at).toISOString().slice(0,10);
      const firstOfDay=i===0||new Date(messages[i-1].created_at).toISOString().slice(0,10)!==day;
      return <div key={m.id} className="tc-entry">
       {firstOfDay&&<div className="tc-day">{new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m.created_at))}</div>}
       <article className={'tc-message '+(isStaff?'tc-message-staff':'')}>
        <span className="tc-avatar">{isStaff?<img src="/mark.svg" alt=""/>:<UserAvatar size={36}/>}</span>
        <div className="tc-message-main">
         <div className="tc-message-by"><strong>{name}</strong>{isStaff&&<span className="tc-role">Support</span>}<time dateTime={m.created_at} title={ticketDate(m.created_at)}>{new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'}).format(new Date(m.created_at))} UTC</time></div>
         <div className="tc-message-content">{doc?<RichRender content={doc} legacy=""/>:<p>{m.body}</p>}<TicketAttachments attachments={m.attachments}/></div>
        </div>
       </article>
      </div>
     })}
    </TicketScroll>
    {history?<div className="tc-state"><Archive size={18}/> Historical snapshot. Continue the conversation in Discord.</div>:closed?<div className="tc-state"><Lock size={17}/> Ticket closed. Reopen to send a reply.</div>:currentPage===1?<TicketReplyForm id={id} staff={staff} attachmentsEnabled={attachmentsEnabled}/>:<div className="tc-state"><Link className="button secondary" href={url}>Go to latest replies</Link></div>}
   </section>
   <aside className="tc-sidebar">
    <section className="tc-card">
     <h2>Ticket details</h2>
     <dl>
      <div><dt>Status</dt><dd>{history?'Discord history':<TicketStatusBadge status={ticket.status}/>}</dd></div>
      <div><dt>Category</dt><dd>{categoryLabel(ticket.category)}</dd></div>
      <div><dt>Created</dt><dd>{ticketDate(ticket.created_at)}</dd></div>
      {staff&&<div><dt>Assigned to</dt><dd>{ticket.assigned_to?ticket.assigned_name||'Support staff':'Unassigned'}</dd></div>}
     </dl>
     {!history&&<div className="tc-actions">{staff&&!closed&&<TicketClaimAction id={id} claimed={!!ticket.assigned_to}/>}<TicketStatusAction id={id} staff={staff} closed={closed}/></div>}
    </section>
    {staff&&<section className="tc-card"><h2>Customer</h2><div className="tc-customer"><UserAvatar size={38}/><strong>{customer}</strong></div>{ticket.user_id&&<Link className="button secondary" href={'/admin/customers/'+ticket.user_id}>View customer</Link>}</section>}
    {staff&&<section className="tc-card tc-danger"><AdminTicketDelete id={id} number={ticket.ticket_number} history={history}/></section>}
   </aside>
  </div>
 </div>;
}

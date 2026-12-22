import {UserAvatar} from './user-avatar';
import Link from 'next/link';
import {ArrowLeft,ChevronLeft,ChevronRight} from 'lucide-react';
import {getTicket,ticketBase} from '@/lib/ticket-queries';
import {categoryLabel,ticketDate,ticketLabel} from '@/lib/tickets';
import {TicketStatusBadge} from './ticket-list';
import {TicketReplyForm,TicketStatusAction} from './ticket-forms';
export async function TicketThread({id,staff=false,page}:{id:string;staff?:boolean;page?:unknown}){
 const data=await getTicket(staff,id,page);if(!data)return <div className="panel empty">Connect Supabase to view your ticket.</div>;
 const {ticket,messages,page:currentPage,pageCount}=data,base=ticketBase(staff),url=base+'/'+id;
 return <div className="ticket-page"><Link className="text-link ticket-back" href={base}><ArrowLeft size={16}/> Support tickets</Link><div className="page-heading-row ticket-thread-heading"><div><h1>{ticket.subject}</h1><div className="ticket-meta"><span>{ticketLabel(ticket.ticket_number)}</span><span>{categoryLabel(ticket.category)}</span><TicketStatusBadge status={ticket.status}/></div></div><TicketStatusAction id={id} staff={staff} closed={ticket.status==='closed'}/></div>
  <div className="ticket-messages" aria-label="Ticket conversation">{messages.map(m=><article className={'panel ticket-message '+(m.author_role==='admin'?'staff-message':'')} key={m.id}><div className="ticket-message-heading"><span className={'ticket-avatar '+(m.author_role==='admin'?'team-avatar':'')}>{m.author_role==='admin'?<img src="/mark.svg" alt=""/>:<UserAvatar size={36}/>}</span><div><strong>{m.author_role==='admin'?'Embernix Support':ticket.customer?.username??'Customer'}</strong>{m.author_role==='admin'&&<span className="ticket-team-label">Support team</span>}<small>{ticketDate(m.created_at)}</small></div></div><p>{m.body}</p></article>)}</div>
  {pageCount>1&&<nav className="pagination" aria-label="Conversation pages">{currentPage<pageCount&&<Link className="button secondary" href={url+'?page='+(currentPage+1)}><ChevronLeft size={16}/> Older</Link>}<span>Page {currentPage} of {pageCount}</span>{currentPage>1&&<Link className="button secondary" href={url+'?page='+(currentPage-1)}>Newer <ChevronRight size={16}/></Link>}</nav>}
  {ticket.status==='closed'?<div className="panel ticket-closed"><p>This ticket is closed. Reopen it if you need further assistance.</p></div>:currentPage===1?<TicketReplyForm id={id} staff={staff}/>:<Link className="button secondary" href={url}>Go to latest replies</Link>}
 </div>
}

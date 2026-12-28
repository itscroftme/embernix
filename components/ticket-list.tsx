
import { UISearchField } from './ui/search-field';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';
import Link from 'next/link';
import {Plus,Search,MessagesSquare,ChevronLeft,ChevronRight} from 'lucide-react';
import {listTickets,ticketBase} from '@/lib/ticket-queries';
import {categoryLabel,statusLabel,ticketDate,ticketLabel,ticketStatuses,type TicketQuery,type TicketStatus} from '@/lib/tickets';
export function TicketStatusBadge({status}:{status:TicketStatus}){return <span className={'ticket-status ticket-status-'+status}>{statusLabel(status)}</span>}
export async function TicketList({staff=false,params}:{staff?:boolean;params:TicketQuery}){
 const data=await listTickets(staff,params);if(!data)return <div className="panel empty">Connect Supabase to use support tickets.</div>;
 const base=ticketBase(staff);
 const href=(page:number)=>{const q=new URLSearchParams();if(data.q)q.set('q',data.q);if(data.status!=='all')q.set('status',data.status);if(page>1)q.set('page',String(page));return base+(q.size?'?'+q:'')};
 return <div className="ticket-page"><div className="page-heading-row"><h1>Support tickets</h1>{!staff&&<Link className="button primary" href={base+'/new'}><Plus size={17}/> Create ticket</Link>}</div>
  {data.error?<div className="panel empty"><h3>Unable to load tickets</h3><p className="muted">Please try again later.{staff?' Check that the support migration has been installed.':''}</p></div>:<>
  <form action={base} method="get" className="ticket-filters"><UISearchField className="search small"><Search aria-hidden="true" size={17}/><UIInput name="q" aria-label="Search tickets by subject or number" defaultValue={data.q} placeholder="Search tickets" maxLength={120}/></UISearchField><select name="status" aria-label="Ticket status" defaultValue={data.status}><option value="all">All statuses</option><option value="history">Discord history</option>{ticketStatuses.map(v=><option value={v} key={v}>{statusLabel(v)}</option>)}</select><UIButton className={staff?"button secondary":"button primary"}>Search</UIButton>{(data.q||data.status!=='all')&&<Link className="text-link" href={base}>Reset</Link>}</form>
  <div className="panel table-wrap ticket-table">{data.tickets.length>0?<table><thead><tr><th>Ticket</th><th>Subject</th>{staff&&<><th>Customer</th><th>Updated</th></>}<th>Status</th></tr></thead><tbody>{data.tickets.map(t=><tr key={t.id}><td><Link className="ticket-number-link" href={base+'/'+t.id}>{ticketLabel(t.ticket_number)}</Link></td><td><Link className="ticket-subject" href={base+'/'+t.id}>{t.subject}</Link>{staff&&<small>{categoryLabel(t.category)}</small>}</td>{staff&&<><td>{t.customer?.username??'Customer'}</td><td className="ticket-date">{ticketDate(t.updated_at)}</td></>}<td>{t.source==='discord'?<span className="muted">History</span>:<TicketStatusBadge status={t.status}/>}</td></tr>)}</tbody></table>:<div className="empty"><MessagesSquare size={30}/><h3>{data.q||data.status!=='all'?'No matching tickets':'No support tickets yet'}</h3>{!staff&&!data.q&&data.status==='all'&&<Link className="text-link" href={base+'/new'}>Create a ticket</Link>}</div>}</div>
  {data.pageCount>1&&<nav aria-label="Ticket pages" className="pagination">{data.page>1&&<Link className="button secondary" href={href(data.page-1)}><ChevronLeft size={16}/> Previous</Link>}<span>Page {data.page} of {data.pageCount}</span>{data.page<data.pageCount&&<Link className="button secondary" href={href(data.page+1)}>Next <ChevronRight size={16}/></Link>}</nav>}
  </>}
 </div>
}

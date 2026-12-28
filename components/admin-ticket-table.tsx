'use client';
import Link from 'next/link';
import type {SupportTicket} from '@/lib/tickets';
import {ticketCustomerLabel,statusLabel,ticketLabel,ticketDate} from '@/lib/tickets';
import {useAdminBulk} from './admin-bulk';
import {UIButton} from './ui/button';
import {Trash2,ArchiveX} from 'lucide-react';
export function AdminTicketTable({tickets,history=false}:{tickets:SupportTicket[];history?:boolean}){
 const labels=Object.fromEntries(tickets.map(t=>[t.id,ticketLabel(t.ticket_number)]));
 const bulk=useAdminBulk(history?'ticket_history':'tickets',tickets.map(t=>t.id),undefined,labels);
 return <>{bulk.toolbar}<div className="sa-table-scroll"><table className="sa-table sa-ticket-table"><colgroup><col className="sa-col-check"/><col className="sa-col-id"/><col/><col className="sa-col-customer"/><col className="sa-col-assigned"/><col className="sa-col-date"/><col className="sa-col-status"/><col className="sa-col-actions"/></colgroup><thead><tr>{bulk.header}{['Ticket','Subject','Customer','Assigned to','Updated','Status','Action'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>{tickets.map(t=><tr key={t.id}>{bulk.cell(t.id)}<td>{ticketLabel(t.ticket_number)}</td><td><Link className="sa-subject" href={'/admin/tickets/'+t.id} title={t.subject}>{t.subject}</Link></td><td className="sa-wrap">{ticketCustomerLabel(t)}</td><td className="sa-wrap">{t.assigned_to?t.assigned_name||'Support staff':'Unassigned'}</td><td className="sa-wrap">{ticketDate(t.updated_at)}</td><td className={'sa-status '+(history?'':t.status)}>{history?'History':statusLabel(t.status)}</td><td><div className="catalog-actions"><Link className="button secondary" href={'/admin/tickets/'+t.id}>View</Link><UIButton type="button" className="text-link admin-bulk-danger" aria-label={(history?'Remove history ':'Delete ticket ')+ticketLabel(t.ticket_number)} title={history?'Remove history':'Delete ticket'} disabled={bulk.busy} onClick={()=>bulk.one(t.id,history?'hide':'delete')}>{history?<ArchiveX size={17}/>:<Trash2 size={17}/>}</UIButton></div></td></tr>)}</tbody></table></div>{bulk.confirmation}</>;
}
export function AdminTicketDelete({id,number,history=false}:{id:string;number:number;history?:boolean}){
 const bulk=useAdminBulk(history?'ticket_history':'tickets',[id],'/admin/tickets'+(history?'?status=history':''),{[id]:ticketLabel(number)});
 return <><UIButton type="button" className="button secondary admin-bulk-danger" disabled={bulk.busy} onClick={()=>bulk.one(id,history?'hide':'delete')}>{history?<ArchiveX size={16}/>:<Trash2 size={16}/>} {history?'Remove history':'Delete ticket'}</UIButton>{bulk.toolbar}{bulk.confirmation}</>;
}

import {Paperclip,Download} from 'lucide-react';
import type {TicketAttachment} from '@/lib/tickets';
export function TicketAttachments({attachments}:{attachments?:TicketAttachment[]}){
 if(!attachments?.length)return null;
 return <div className="ticket-attachments">{attachments.map(a=><a className="button secondary" href={'/api/tickets/attachments/'+a.id} key={a.id}><Paperclip size={15}/><span>{a.filename}</span><small>{Math.ceil(a.byte_size/1024)} KB</small><Download size={15}/></a>)}</div>
}

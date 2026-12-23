import {CreateTicketForm} from '@/components/ticket-forms';
import {ticketSession} from '@/lib/ticket-queries';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
export const metadata={title:'Create ticket'};
export default async function Page(){
 if(!await ticketSession(false))return <div className="panel empty">Connect Supabase to use support tickets.</div>;
 return <div className="ticket-page"><div className="page-heading-row"><h1>Create ticket</h1><Link className="button secondary" href="/account/tickets"><ArrowLeft size={16}/>Back to tickets</Link></div><CreateTicketForm/></div>
}

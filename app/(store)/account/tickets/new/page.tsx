import {CreateTicketForm} from '@/components/ticket-forms';
import {ticketSession} from '@/lib/ticket-queries';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
export const metadata={title:'Create ticket'};
export default async function Page(){
 if(!await ticketSession(false))return <div className="panel empty">Connect Supabase to use support tickets.</div>;
 return <div className="ticket-page"><Link className="text-link ticket-back" href="/account/tickets"><ArrowLeft size={16}/> Support tickets</Link><h1>Create ticket</h1><CreateTicketForm/></div>
}

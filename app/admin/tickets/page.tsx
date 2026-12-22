import {TicketList} from '@/components/ticket-list';
import type {TicketQuery} from '@/lib/tickets';
export const metadata={title:'Support tickets'};
export default async function Page({searchParams}:{searchParams:Promise<TicketQuery>}){return <TicketList staff params={await searchParams}/>}

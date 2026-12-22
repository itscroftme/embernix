import {TicketThread} from '@/components/ticket-thread';
export const metadata={title:'Support ticket'};
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string|string[]}>}){const {id}=await params;return <TicketThread id={id} page={(await searchParams).page}/>}

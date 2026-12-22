import {TicketThread} from '@/components/ticket-thread';
export const metadata={title:'Support ticket'};
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string|string[]}>}){const {id}=await params;return <TicketThread id={id} staff page={(await searchParams).page}/>}

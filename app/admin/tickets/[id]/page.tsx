import '@/components/admin-commerce.css';
import '../../support-admin.css';
import {AdminTicketThread} from '@/components/admin-ticket-thread';
export const metadata={title:'Support ticket'};
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string|string[]}>}){const {id}=await params;return <AdminTicketThread id={id} staff page={(await searchParams).page}/>}

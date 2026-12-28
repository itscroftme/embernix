import {TicketThread} from './ticket-thread';
export async function AdminTicketThread({id,staff=true,page}:{id:string;staff?:boolean;page?:unknown}){
 return <TicketThread id={id} staff={staff} page={page}/>;
}

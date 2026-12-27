export const ticketCategories = [
  {value:'general',label:'General inquiry'},
  {value:'technical',label:'Product / technical support'},
  {value:'billing',label:'Billing & payments'},
  {value:'downloads',label:'Downloads & access'}
] as const;
export const ticketStatuses = ['open','replied','closed'] as const;
export type TicketStatus = typeof ticketStatuses[number];
export type SupportTicket = {id:string;ticket_number:number;user_id:string|null;source?:'website'|'discord';discord_creator_name?:string|null;assigned_to?:string|null;assigned_name?:string|null;subject:string;category:string;status:TicketStatus;created_at:string;updated_at:string;customer?:{username:string}|null};
export type TicketAttachment={id:string;filename:string;byte_size:number;mime_type:string};
export type TicketMessage = {id:string;message_number:number;ticket_id:string;author_id:string|null;author_role:'customer'|'admin';body:string;created_at:string;attachments?:TicketAttachment[]};
export const ticketLabel=(n:number)=>'#'+String(n).padStart(4,'0');
export const categoryLabel=(value:string)=>ticketCategories.find(c=>c.value===value)?.label??'General inquiry';
export const statusLabel=(value:TicketStatus)=>value[0].toUpperCase()+value.slice(1);
export const ticketDate=(value:string)=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'}).format(new Date(value))+' UTC';
export type TicketQuery={q?:string|string[];status?:string|string[];page?:string|string[]};
export const ticketPage=(p:unknown)=>typeof p==='string'&&/^\d{1,6}$/.test(p)?Math.max(1,Number(p)):1;

export const ticketCustomerLabel=(t:SupportTicket)=>t.customer?.username??(t.discord_creator_name?t.discord_creator_name+' (Discord guest)':'Customer');

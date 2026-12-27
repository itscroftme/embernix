import {currentUser,db} from '@/lib/supabase';
import {discordAdmin} from '@/lib/discord-oauth';
import {z} from 'zod';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!z.uuid().safeParse(id).success||!await currentUser())return new Response('Not found',{status:404});
 const s=await db();
 const {data,error}=await s.from('support_ticket_attachments').select('object_path,filename,byte_size').eq('id',id).maybeSingle();
 if(error||!data||!(/^[A-Za-z0-9_.-]{1,100}$/).test(data.filename))return new Response('Not found',{status:404});
 const item=await discordAdmin().storage.from('support-attachments').download(data.object_path);
 if(item.error||!item.data||item.data.size!==data.byte_size)return new Response('Attachment unavailable',{status:404});
 return new Response(item.data,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+data.filename+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}

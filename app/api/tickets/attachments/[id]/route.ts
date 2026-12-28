import {currentUser,db} from '@/lib/supabase';
import {discordAdmin} from '@/lib/discord-oauth';
import {z} from 'zod';
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!z.uuid().safeParse(id).success||!await currentUser())return new Response('Not found',{status:404});
 const s=await db();
 const {data,error}=await s.from('support_ticket_attachments').select('object_path,filename,byte_size').eq('id',id).maybeSingle();
 if(error||!data)return new Response('Not found',{status:404});
 const item=await discordAdmin().storage.from('support-attachments').download(data.object_path);
 if(item.error||!item.data)return new Response('Attachment file is missing or unavailable in storage.',{status:404});
 if(item.data.size!==data.byte_size)return new Response('Attachment size does not match its saved metadata.',{status:409});
 const filename=data.filename.replace(/[^A-Za-z0-9_.-]/g,'_').slice(0,100)||'attachment';
 return new Response(item.data,{headers:{'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+filename+'"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}

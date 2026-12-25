'use server';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {redirect} from 'next/navigation';
export async function saveDiscord(form:FormData){
 const a=await requireAdmin();if(!a)throw new Error('Administrator access required.');
 const id=String(form.get('guild_id')||'').trim();
 try{await discordInventory(id);}catch{redirect('/admin/integrations/discord?result=connection-error');}
 const {error}=await a.s.from('discord_integration').upsert({id:true,guild_id:id,updated_at:new Date().toISOString()});
 if(error)redirect('/admin/integrations/discord?result=database-error');
 redirect('/admin/integrations/discord?result=saved');
}

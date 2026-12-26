'use server';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
export async function saveDiscord(form:FormData){
 const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};
 const id=String(form.get('guild_id')||'').trim();
 try{await discordInventory(id);}catch{return {error:'Unable to verify the Discord connection. Check the server and bot permissions.'};}
 const {error}=await a.s.from('discord_integration').upsert({id:true,guild_id:id,updated_at:new Date().toISOString()});
 if(error)return {error:'Unable to save settings.'};
 revalidatePath('/admin/integrations/discord');
 revalidatePath('/admin/integrations');
 return {message:'Discord configuration saved.'};
}

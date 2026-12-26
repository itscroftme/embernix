'use server';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {discordEvents} from '@/lib/discord-notification-events';
export async function saveChannels(form:FormData){
 const a=await requireAdmin(); if(!a)return {error:'Administrator access required.'};
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 if(error||!data||form.get('guild_id')!==data.guild_id)return {error:'Unable to verify the Discord connection. Check the server and bot permissions.'};
 const inventory=await discordInventory(data.guild_id).catch(()=>null);
 if(!inventory)return {error:'Unable to verify the Discord connection. Check the server and bot permissions.'};
 const allowed=inventory.channels.filter(c=>c.type===0||c.type===5);
 const rows=discordEvents.map(([event])=>({guild_id:data.guild_id,event,channel_id:String(form.get(event)||'')||null}));
 if(rows.some(r=>r.channel_id&&!allowed.some(c=>c.id===r.channel_id)))return {error:'Select an available text or announcement channel.'};
 const {error:saveError}=await a.s.from('discord_notification_channels').upsert(rows,{onConflict:'guild_id,event'});
 if(saveError)return {error:'Unable to save settings.'};
 revalidatePath('/admin/integrations/discord/channels');
 return {message:'Channel settings saved.'};
}

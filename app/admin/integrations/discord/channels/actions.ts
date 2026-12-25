'use server';
import {requireAdmin} from '@/lib/actions';
import {discordInventory} from '@/lib/discord-foundation';
import {discordEvents} from '@/lib/discord-notification-events';
import {redirect} from 'next/navigation';
const path='/admin/integrations/discord/channels';
export async function saveChannels(form:FormData){
 const a=await requireAdmin(); if(!a)throw new Error('Administrator access required.');
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 if(error||!data||form.get('guild_id')!==data.guild_id)redirect(path+'?result=connection-error');
 const inventory=await discordInventory(data.guild_id).catch(()=>null);
 if(!inventory)redirect(path+'?result=connection-error');
 const allowed=inventory.channels.filter(c=>c.type===0||c.type===5);
 const rows=discordEvents.map(([event])=>({guild_id:data.guild_id,event,channel_id:String(form.get(event)||'')||null}));
 if(rows.some(r=>r.channel_id&&!allowed.some(c=>c.id===r.channel_id)))redirect(path+'?result=invalid-channel');
 const {error:saveError}=await a.s.from('discord_notification_channels').upsert(rows,{onConflict:'guild_id,event'});
 redirect(path+'?result='+(saveError?'database-error':'saved'));
}

'use server';
import {requireAdmin} from '@/lib/actions';
import {discordAdmin} from '@/lib/discord-oauth';
import {discordInventory} from '@/lib/discord-foundation';
import {categoryDefaults,ticketEmoji,ticketSwitches} from '@/lib/discord-ticket-settings';
import {revalidatePath} from 'next/cache';
import {randomUUID} from 'node:crypto';
export async function saveTicketSettings(form:FormData,intention:'save'|'publish'|'remove'){
 const admin=await requireAdmin();if(!admin?.user.email_confirmed_at)return {error:'Verified administrator access required.'};
 if(!['save','publish','remove'].includes(intention))return {error:'Invalid action.'};
 const {data:integration}=await admin.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 if(!integration?.guild_id)return {error:'Connect your Discord server first.'};
 const guild_id=integration.guild_id as string;
 const s=discordAdmin();
 const {data:existing,error:readError}=await s.from('discord_ticket_settings').select('guild_id,panel_request_id,panel_processed_id').eq('guild_id',guild_id).maybeSingle();
 if(readError)return {error:'Apply migration 035 before saving ticket settings.'};
 if(intention==='remove'){
  if(!existing)return {error:'Save the ticket configuration first.'};
  const {error}=await s.from('discord_ticket_settings').update({panel_request_id:randomUUID(),panel_action:'remove',updated_at:new Date().toISOString()}).eq('guild_id',guild_id);
  if(error)return {error:'Unable to queue panel removal.'};
  revalidatePath('/admin/integrations/discord/tickets');return {message:'Panel removal queued.'};
 }
 const inv=await discordInventory(guild_id).catch(()=>null);if(!inv)return {error:'Unable to verify Discord channels and roles.'};
 const val=(name:string)=>String(form.get(name)??'').trim(),flag=(name:string)=>form.get(name)==='on';
 const panel=val('panel_channel_id'),open=val('open_category_id'),closed=val('closed_category_id');
 const enabled=flag('enabled');
 if((enabled||intention==='publish')&&(!panel||!open))return {error:'Select a panel channel and open ticket category.'};
 if(intention==='publish'&&!enabled)return {error:'Enable Discord tickets before publishing.'};
 if(panel&&!inv.channels.some(c=>c.id===panel&&c.type===0)||[open,closed].some(id=>id&&!inv.categories.some(c=>c.id===id))||closed&&open===closed)return {error:'Choose valid and distinct Discord channels and categories.'};
 const roles=Array.from({length:5},(_,i)=>val('role_'+i)).filter(Boolean);
 if(new Set(roles).size!==roles.length||roles.some(id=>!inv.roles.some(r=>r.id===id&&!r.managed)))return {error:'Select distinct, unmanaged support roles.'};
 const max_open=Number(val('max_open')),retention_hours=Number(val('retention_hours'));
 if(!Number.isInteger(max_open)||max_open<1||max_open>20||!Number.isInteger(retention_hours)||retention_hours<1||retention_hours>720)return {error:'Check ticket limit and retention period.'};
 const panel_title=val('panel_title'),panel_description=val('panel_description'),channel_prefix=val('channel_prefix'),accent=val('accent');
 if(!panel_title||panel_title.length>80||!panel_description||panel_description.length>400||!(/^[a-z][a-z0-9-]{0,19}$/).test(channel_prefix)||!(/^#[0-9a-f]{6}$/i).test(accent))return {error:'Check panel title, description, accent and channel prefix.'};
 const categories=categoryDefaults.map(c=>({value:c.value,label:val(c.value+'_label'),description:val(c.value+'_description'),emoji:val(c.value+'_emoji'),enabled:flag(c.value+'_enabled')}));
 if(!categories.some(c=>c.enabled)||categories.some(c=>!c.label||c.label.length>70||!c.description||c.description.length>100||!ticketEmoji.includes(c.emoji)))return {error:'Enable a category and provide valid labels and descriptions.'};
 const patch={website_sync:false,notify_staff:false,notify_customer:false,...Object.fromEntries(ticketSwitches.map(([key])=>[key,flag(key)])),panel_channel_id:panel||null,open_category_id:open||null,closed_category_id:closed||null,staff_role_ids:roles,max_open,retention_hours,panel_title,panel_description,channel_prefix,accent,categories,updated_at:new Date().toISOString(),...(intention==='publish'?{panel_request_id:randomUUID(),panel_action:'publish'}:{})};
 const {error}=existing?await s.from('discord_ticket_settings').update(patch).eq('guild_id',guild_id):await s.from('discord_ticket_settings').insert({guild_id,...patch});
 if(error)return {error:'Unable to save ticket settings. Check the configuration and migration.'};
 revalidatePath('/admin/integrations/discord/tickets');
 return {message:intention==='publish'?'Settings saved. Panel publication queued.':'Ticket settings saved.'};
}

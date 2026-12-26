'use server';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from '@/lib/actions';
import {assignableDiscordRoles} from '@/lib/discord-foundation';
export async function saveGlobalRoles(form:FormData){
 const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 if(error||!data)return {error:'Unable to verify the Discord connection. Check the server and bot permissions.'};
 if(form.get('guild_id')!==data.guild_id)return {error:'Unable to verify the Discord connection. Check the server and bot permissions.'};
 const client=String(form.get('client_role_id')||'')||null;
 const platform=String(form.get('platform_role_id')||'')||null;
 const platformPolicy=form.get('platform_role_id_policy')==='exclusive'&&platform?'exclusive':'shared';
 const roles=await assignableDiscordRoles(data.guild_id).catch(()=>null);
 if(!roles)return {error:'Unable to verify the Discord connection. Check the server and bot permissions.'};
 if([client,platform].some(id=>id!==null&&!roles.some(r=>r.id===id))||(client!==null&&client===platform))return {error:'Choose distinct, assignable roles or None.'};
 const {data:saved,error:saveError}=await a.s.from('discord_integration').update({client_role_id:client,platform_role_id:platform,client_role_policy:'shared',platform_role_policy:platformPolicy,updated_at:new Date().toISOString()}).eq('id',true).eq('guild_id',data.guild_id).select('id').maybeSingle();
 if(saveError||!saved)return {error:'Unable to save settings.'};
 revalidatePath('/admin/integrations/discord/roles');
 return {message:'Role mappings saved.'};
}

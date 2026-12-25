'use server';
import {requireAdmin} from '@/lib/actions';
import {assignableDiscordRoles} from '@/lib/discord-foundation';
import {redirect} from 'next/navigation';
const path='/admin/integrations/discord/roles';
export async function saveGlobalRoles(form:FormData){
 const a=await requireAdmin();if(!a)throw new Error('Administrator access required.');
 const {data,error}=await a.s.from('discord_integration').select('guild_id').eq('id',true).maybeSingle();
 if(error||!data)redirect(path+'?result=connection-error');
 if(form.get('guild_id')!==data.guild_id)redirect(path+'?result=connection-error');
 const client=String(form.get('client_role_id')||'')||null;
 const platform=String(form.get('platform_role_id')||'')||null;
 const platformPolicy=form.get('platform_role_id_policy')==='exclusive'&&platform?'exclusive':'shared';
 const roles=await assignableDiscordRoles(data.guild_id).catch(()=>null);
 if(!roles)redirect(path+'?result=connection-error');
 if([client,platform].some(id=>id!==null&&!roles.some(r=>r.id===id))||(client!==null&&client===platform))redirect(path+'?result=invalid-role');
 const {data:saved,error:saveError}=await a.s.from('discord_integration').update({client_role_id:client,platform_role_id:platform,client_role_policy:'shared',platform_role_policy:platformPolicy,updated_at:new Date().toISOString()}).eq('id',true).eq('guild_id',data.guild_id).select('id').maybeSingle();
 if(saveError||!saved)redirect(path+'?result=database-error');
 redirect(path+'?result=saved');
}

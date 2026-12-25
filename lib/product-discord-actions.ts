'use server';
import {requireAdmin} from './actions';
import {assignableDiscordRoles} from './discord-foundation';
import {revalidatePath} from 'next/cache';
export async function saveProductDiscordRole(productId:string,guildId:string,roleId:string,policy:string='shared'){
 if(!['shared','exclusive'].includes(policy))return {error:'Invalid role policy.'};
 const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};
 if(!/^[0-9a-f-]{36}$/i.test(productId)||!/^\d{17,20}$/.test(guildId)|| (roleId&&!/^\d{17,20}$/.test(roleId)))return {error:'Invalid mapping.'};
 const {data:g,error}=await a.s.from('discord_integration').select('guild_id,client_role_id,platform_role_id').eq('id',true).maybeSingle();
 if(error||!g||g.guild_id!==guildId)return {error:'Server changed. Refresh and try again.'};
 if(roleId){
 const roles=await assignableDiscordRoles(guildId).catch(()=>null);
 if(!roles||!roles.some(r=>r.id===roleId)||[g.client_role_id,g.platform_role_id].includes(roleId))return {error:'Choose an assignable resource role, not a global role.'};
 }
 const q=a.s.from('discord_product_roles');
 const saved=roleId?await q.upsert({product_id:productId,guild_id:guildId,role_id:roleId,role_policy:policy},{onConflict:'product_id'}):await q.delete().eq('product_id',productId).eq('guild_id',guildId);
 if(saved.error)return {error:saved.error.message};
 revalidatePath('/admin/products');return {message:'Discord role mapping saved.'};
}

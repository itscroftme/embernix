import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {assignableDiscordRoles} from './discord-foundation';
export type ProductDiscordSettings={guildId:string;roles:{id:string;name:string}[];mappings:Record<string,string>;policies:Record<string,string>;error?:string};
export async function loadProductDiscordSettings(s:SupabaseClient):Promise<ProductDiscordSettings>{
 const empty={guildId:'',roles:[],mappings:{},policies:{}};
 const {data:g,error}=await s.from('discord_integration').select('guild_id,client_role_id,platform_role_id').eq('id',true).maybeSingle();
 if(error||!g)return {...empty,error:'Connect Discord in Integrations first.'};
 const {data:rows,error:readError}=await s.from('discord_product_roles').select('product_id,role_id,role_policy').eq('guild_id',g.guild_id);
 if(readError)return {...empty,error:'Product role mappings unavailable. Check migration 012.'};
 const mappings=Object.fromEntries((rows??[]).map(r=>[r.product_id,r.role_id]));
 const policies=Object.fromEntries((rows??[]).map(r=>[r.product_id,r.role_policy]));
 try{const roles=(await assignableDiscordRoles(g.guild_id)).filter(r=>r.id!==g.client_role_id&&r.id!==g.platform_role_id).map(({id,name})=>({id,name}));return {guildId:g.guild_id,roles,mappings,policies};}
 catch{return {...empty,guildId:g.guild_id,mappings,policies,error:'Discord roles unavailable. Refresh to try again.'};}
}

import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {createHash} from 'node:crypto';
export function discordAdmin(){return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});}
export const hashState=(s:string)=>createHash('sha256').update(s).digest('hex');
export function discordOrigin(request:Request){const origin=new URL(request.url).origin;if(process.env.NODE_ENV==='development'&&origin==='http://localhost:3000')return origin;return 'https://www.embernix.org';}
export const stateCookie='embernix_discord_oauth';

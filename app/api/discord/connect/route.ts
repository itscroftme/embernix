import {NextResponse} from 'next/server';
import {randomBytes} from 'node:crypto';
import {currentUser} from '@/lib/supabase';
import {discordAdmin,discordOrigin,hashState,stateCookie} from '@/lib/discord-oauth';
export async function GET(request:Request){
 const user=await currentUser();const origin=discordOrigin(request);
 if(!user)return NextResponse.redirect(new URL('/sign-in',origin));
 if(!process.env.DISCORD_CLIENT_ID||!process.env.DISCORD_CLIENT_SECRET)return NextResponse.json({error:'Discord OAuth is not configured.'},{status:503});
 const admin=discordAdmin();const state=randomBytes(32).toString('hex');
 await admin.from('discord_oauth_states').delete().lt('expires_at',new Date().toISOString());
 const {error}=await admin.from('discord_oauth_states').insert({state_hash:hashState(state),user_id:user.id,expires_at:new Date(Date.now()+600000).toISOString()});
 if(error)return NextResponse.json({error:'Unable to start Discord linking.'},{status:500});
 const url=new URL('https://discord.com/oauth2/authorize');url.search=new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID,response_type:'code',redirect_uri:origin+'/api/discord/callback',scope:'identify',state,prompt:'consent'}).toString();
 const response=NextResponse.redirect(url);response.cookies.set(stateCookie,state,{httpOnly:true,secure:origin.startsWith('https:'),sameSite:'lax',path:'/api/discord',maxAge:600});return response;
}

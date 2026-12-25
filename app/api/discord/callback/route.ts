import {NextRequest,NextResponse} from 'next/server';
import {currentUser} from '@/lib/supabase';
import {discordAdmin,discordOrigin,hashState,stateCookie} from '@/lib/discord-oauth';
export async function GET(request:NextRequest){
 const origin=discordOrigin(request);
 const finish=(result:string)=>{const response=NextResponse.redirect(new URL('/account/settings?discord='+result,origin));response.cookies.set(stateCookie,'',{path:'/api/discord',maxAge:0,httpOnly:true,sameSite:'lax',secure:origin.startsWith('https:')});return response;};
 try{
 const user=await currentUser();const state=request.nextUrl.searchParams.get('state');const code=request.nextUrl.searchParams.get('code');
 if(!user||!state||state!==request.cookies.get(stateCookie)?.value||!code)return finish('invalid');
 const admin=discordAdmin();
 const {data:consumed,error}=await admin.from('discord_oauth_states').delete().eq('state_hash',hashState(state)).eq('user_id',user.id).gt('expires_at',new Date().toISOString()).select('user_id').maybeSingle();
 if(error||!consumed)return finish('invalid');
 const tokenResponse=await fetch('https://discord.com/api/v10/oauth2/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:process.env.DISCORD_CLIENT_ID!,client_secret:process.env.DISCORD_CLIENT_SECRET!,grant_type:'authorization_code',code,redirect_uri:origin+'/api/discord/callback'}),cache:'no-store'});
 if(!tokenResponse.ok)return finish('failed');const token=await tokenResponse.json();
 if(typeof token.access_token!=='string')return finish('failed');
 const identityResponse=await fetch('https://discord.com/api/v10/users/@me',{headers:{Authorization:'Bearer '+token.access_token},cache:'no-store'});
 if(!identityResponse.ok)return finish('failed');const identity=await identityResponse.json();
 if(typeof identity.id!=='string'||!/^\d{17,20}$/.test(identity.id)||typeof identity.username!=='string')return finish('failed');
 const {data:existing,error:readError}=await admin.from('discord_accounts').select('discord_id').eq('user_id',user.id).maybeSingle();
 if(readError)return finish('failed');if(existing)return finish(existing.discord_id===identity.id?'connected':'already_linked');
 const {error:writeError}=await admin.from('discord_accounts').insert({user_id:user.id,discord_id:identity.id,username:identity.username,avatar:typeof identity.avatar==='string'?identity.avatar:null});
 return finish(writeError?(writeError.code==='23505'?'already_linked':'failed'):'connected');
 }catch{return finish('failed');}
}

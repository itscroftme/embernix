import {NextResponse} from 'next/server';
import {currentUser} from '@/lib/supabase';
import {discordAdmin,discordOrigin} from '@/lib/discord-oauth';
export async function POST(request:Request){
 if(request.headers.get('origin')!==discordOrigin(request))return NextResponse.json({error:'Invalid origin'},{status:403});
 const user=await currentUser();if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});
 try{const admin=discordAdmin();const {error:stateError}=await admin.from('discord_oauth_states').delete().eq('user_id',user.id);if(stateError)throw stateError;
 const {error}=await admin.from('discord_accounts').delete().eq('user_id',user.id);if(error)throw error;
 return NextResponse.json({connected:false},{headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({error:'Unable to disconnect Discord.'},{status:500});}
}

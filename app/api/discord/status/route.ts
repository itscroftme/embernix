import {NextResponse} from 'next/server';
import {currentUser} from '@/lib/supabase';
import {discordAdmin} from '@/lib/discord-oauth';
export async function GET(){const user=await currentUser();if(!user)return NextResponse.json({error:'Unauthorized'},{status:401});const {data,error}=await discordAdmin().from('discord_accounts').select('discord_id,username,avatar,linked_at').eq('user_id',user.id).maybeSingle();return NextResponse.json(error?{error:'Unable to read connection'}:{connected:!!data,account:data},{status:error?500:200,headers:{'Cache-Control':'no-store'}});}

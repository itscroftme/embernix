import {NextRequest,NextResponse} from 'next/server';
import {db,configured} from '@/lib/supabase';
import {safeAuthReturn} from '@/lib/auth-route-policy';
import type {EmailOtpType} from '@supabase/supabase-js';
export async function GET(req:NextRequest){
 const url=new URL(req.url),requested=url.searchParams.get('next'),type=url.searchParams.get('type');
 // Recovery is the only exception to normal post-auth destination policy.
 // Preserve the existing PKCE callback used by password reset emails.
 const recovery=type==='recovery'||requested==='/reset-password';
 const next=recovery?'/reset-password':safeAuthReturn(requested);
 if(configured()){
  const s=await db(),code=url.searchParams.get('code'),token_hash=url.searchParams.get('token_hash');
  if(code){const {error}=await s.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(new URL(next,url.origin));}
  else if(token_hash&&type&&['signup','email','recovery','email_change','invite','magiclink'].includes(type)){
   const {error}=await s.auth.verifyOtp({token_hash,type:type as EmailOtpType});
   if(!error)return NextResponse.redirect(new URL(type==='recovery'?'/reset-password':safeAuthReturn(requested),url.origin));
  }
 }
 return NextResponse.redirect(new URL(recovery?'/forgot-password?error=invalid-link':'/sign-in?error=invalid-link',url.origin));
}

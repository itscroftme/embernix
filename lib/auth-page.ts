import 'server-only';
import {redirect} from 'next/navigation';
import {currentUser,configured,db} from '@/lib/supabase';
import {guestRedirect,safeAuthReturn} from '@/lib/auth-route-policy';
type Params={next?:string;email?:string;error?:string;reset?:string};
export async function authPageProps(mode:string,q:Params){
 if(mode==='reset-password'){
  // A recovery callback creates a real authenticated session; this page
  // intentionally remains accessible with that session.
  if(configured()){
   const s=await db(),{data}=await s.auth.getUser();
   if(!data.user)redirect('/forgot-password?error=invalid-link');
  }
 }else{
  const destination=guestRedirect(mode,await currentUser(),q.next);
  if(destination)redirect(destination);
 }
 return {next:safeAuthReturn(q.next),email:typeof q.email==='string'?q.email:'',initialMessage:q.error==='invalid-link'?'This verification or reset link is invalid or expired.':q.reset==='1'?'Password reset successfully. Sign in again.':''};
}

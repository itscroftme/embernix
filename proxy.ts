import {createServerClient} from '@supabase/ssr';
import {NextResponse,type NextRequest} from 'next/server';
import {protectedPage,safeAuthReturn} from './lib/auth-route-policy';
export async function proxy(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 let response=NextResponse.next({request});
 if(!url||!key)return response;
 const supabase=createServerClient(url,key,{cookies:{getAll:()=>request.cookies.getAll(),setAll(items){items.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});items.forEach(({name,value,options})=>response.cookies.set(name,value,options));}}});
 const {data:{user}}=await supabase.auth.getUser();
 // Preserve the exact requested account/admin page for signed-out visitors.
 // Actions/API calls keep their existing authorization and response contracts.
 if(!user&&request.method==='GET'&&protectedPage(request.nextUrl.pathname)){
  const original=request.nextUrl.clone();original.searchParams.delete('_rsc');
  const destination=new URL('/sign-in',request.url);
  destination.searchParams.set('next',safeAuthReturn(original.pathname+original.search));
  const redirect=NextResponse.redirect(destination);
  // Keep session refresh/invalid-session cookie changes on redirect responses.
  for(const cookie of response.cookies.getAll())redirect.cookies.set(cookie);
  return redirect;
 }
 return response;
}
export const config={matcher:['/((?!api/webhooks/|api/cron/|_next/static|_next/image|favicon.ico|images/|mark.svg).*)']};

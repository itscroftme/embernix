import {cache} from 'react';
import 'server-only';
import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
export const configured=()=>Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
export const preview=()=>!configured()&&(process.env.NEXT_PUBLIC_PREVIEW_MODE==='true'||process.env.NODE_ENV==='development');
export async function db(){
 if(!configured())throw new Error('Configure Supabase first.');
 const jar=await cookies();
 return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{cookies:{getAll:()=>jar.getAll(),setAll:(items)=>{try{items.forEach(({name,value,options})=>jar.set(name,value,options))}catch{/* Server Components cannot write; proxy refreshes sessions. */}}}});
}
export const currentUser=cache(async function(){if(!configured())return null; const s=await db();const {data}=await s.auth.getUser();if(!data.user)return null; const {data:allowed,error}=await s.rpc('account_allowed',{p_user:data.user.id});return !error&&allowed===true?data.user:null;});

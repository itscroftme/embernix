import {currentUser,db} from '@/lib/supabase';
import {service,uuid} from '@/lib/payments/core';
import {NextResponse} from 'next/server';
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const user=await currentUser();
 if(!user)return NextResponse.json({error:'Sign in required'},{status:401});
 const {id}=await params;
 if(!uuid(id))return NextResponse.json({error:'Invalid add-on'},{status:400});
 const s=await db();
 const {data:path,error}=await s.rpc('addon_download_path',{p_addon:id});
 if(error||typeof path!=='string'||!path)return NextResponse.json({error:'Download not available'},{status:403});
 const {data,error:storageError}=await service().storage.from('product-downloads').createSignedUrl(path,60,{download:true});
 if(storageError||!data)return NextResponse.json({error:'File unavailable'},{status:404});
 const response=NextResponse.redirect(data.signedUrl);response.headers.set('Cache-Control','private, no-store');return response;
}

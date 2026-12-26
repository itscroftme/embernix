import {currentUser} from '@/lib/supabase';
import {requireAdmin} from '@/lib/actions';
import {siteUrl,uuid} from '@/lib/payments/core';
import {readPaymentOrder,reconcileOrder} from '@/lib/payments/reconcile';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(req:Request){
 if(req.headers.get('origin')!==siteUrl())return Response.json({error:'Invalid request origin.'},{status:403});
 const user=await currentUser();if(!user)return Response.json({error:'Sign in first.'},{status:401});
 const input=await req.json().catch(()=>null);
 if(!input||!uuid(input.order)||!['check','cancel'].includes(input.action)||typeof input.admin!=='boolean')return Response.json({error:'Invalid request.'},{status:400});
 if(input.admin&&(!await requireAdmin()||input.action==='cancel'))return Response.json({error:'Administrator access required.'},{status:403});
 const owner=input.admin?undefined:user.id;
 try{
  const o=await readPaymentOrder(input.order,owner);if(!o)return Response.json({error:'Order not found.'},{status:404});
  const result=await reconcileOrder(o.id,input.admin?'admin':'customer',owner,input.action==='cancel');
  return Response.json(result,{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'Unable to verify payment right now.'},{status:503})}
}

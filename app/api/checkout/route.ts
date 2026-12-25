import {currentUser} from '@/lib/supabase';
import {available,chosenProvider,mode,service,siteUrl,openCheckout,type Snapshot} from '@/lib/payments/core';
import {z} from 'zod';
const input=z.object({productIds:z.array(z.uuid()).min(1).max(50),couponCode:z.string().max(40).nullable().optional(),acceptedTerms:z.literal(true)});
export async function POST(req:Request){
 if(!available())return Response.json({error:'Checkout is temporarily unavailable.'},{status:503});
 if(req.headers.get('origin')!==siteUrl())return Response.json({error:'Invalid request origin.'},{status:403});
 const u=await currentUser();if(!u?.email_confirmed_at)return Response.json({error:'Sign in with a verified email to checkout.'},{status:401});
 const parsed=input.safeParse(await req.json().catch(()=>null));if(!parsed.success)return Response.json({error:'Invalid cart or policy acceptance missing.'},{status:400});
 const p=chosenProvider()!,m=mode()!,s=service();
 const addonCheck=await s.from('software_addons').select('id').in('id',parsed.data.productIds).limit(1);
 if(addonCheck.error)return Response.json({error:'Unable to validate cart.'},{status:503});
 if(addonCheck.data?.length&&(m!=='sandbox'||p!=='paddle'))return Response.json({error:'Add-on payments are currently available only in Paddle sandbox.'},{status:400});
 const {data,error}=await s.rpc('begin_paid_order',{p_user:u.id,p_provider:p,p_environment:m,p_products:[...new Set(parsed.data.productIds)],p_code:parsed.data.couponCode??null});
 if(error)return Response.json({error:error.message},{status:400});
 const o=data as Snapshot;
 try{const checkout=await openCheckout(p,m,o);
  const {error:save}=await s.from('orders').update({checkout_reference:checkout.reference}).eq('id',o.id).eq('status','pending');if(save)throw Error('Unable to save checkout');
  return Response.json({url:checkout.url});
 }catch(e){console.error('Checkout creation failed',o.id,e instanceof Error?e.message:'unknown');await s.from('orders').update({status:'failed'}).eq('id',o.id).eq('status','pending');return Response.json({error:'Unable to start checkout. Check product and coupon availability or contact support.'},{status:502});}
}

import {currentUser} from '@/lib/supabase';
import {available,paymentSettings,service,siteUrl,openCheckout,type Snapshot} from '@/lib/payments/core';
import {reconcileOrder,readPaymentOrder,resumeOrder} from '@/lib/payments/reconcile';
import {z} from 'zod';
const input=z.object({productIds:z.array(z.uuid()).min(1).max(50),couponCode:z.string().max(40).nullable().optional(),acceptedTerms:z.literal(true)});
export async function POST(req:Request){
 const cfg=await paymentSettings();
 if(!available(cfg))return Response.json({error:'Checkout is temporarily unavailable.'},{status:503});
 if(req.headers.get('origin')!==siteUrl(cfg.environment))return Response.json({error:'Invalid request origin.'},{status:403});
 const u=await currentUser();if(!u?.email_confirmed_at)return Response.json({error:'Sign in with a verified email to checkout.'},{status:401});
 const parsed=input.safeParse(await req.json().catch(()=>null));if(!parsed.success)return Response.json({error:'Invalid cart or policy acceptance missing.'},{status:400});
 const p=cfg.active_provider,m=cfg.environment,s=service();
 const addonCheck=await s.from('software_addons').select('id').in('id',parsed.data.productIds).limit(1);
 if(addonCheck.error)return Response.json({error:'Unable to validate cart.'},{status:503});
 // Keep the existing sandbox-only add-on policy until PAY-B verifies live add-ons.
 if(addonCheck.data?.length&&(m!=='sandbox'||p!=='paddle'))return Response.json({error:'Add-on payments are currently available only in Paddle sandbox.'},{status:400});
 const {data,error}=await s.rpc('reserve_configured_payment_checkout',{p_user:u.id,p_provider:p,p_environment:m,p_products:[...new Set(parsed.data.productIds)],p_code:parsed.data.couponCode??null,p_expected_revision:cfg.revision});
 if(error)return Response.json({error:error.code==='40001'?'Checkout settings changed. Refresh and try again.':error.message},{status:error.code==='40001'?409:400});
 const resultUrl=(id:string)=>siteUrl(m)+'/checkout/result?order='+id;
 if(data.kind!=='new'){
  try{
   await reconcileOrder(data.id,'checkout',u.id);
   const existing=await readPaymentOrder(data.id,u.id);
   if(!existing)return Response.json({error:'Unable to verify previous checkout.'},{status:503});
   // Only an exact same cart may resume directly. Changed cart goes to the existing order for review.
   if(data.kind==='reuse'&&existing.status==='pending'){
    const url=await resumeOrder(existing);if(url)return Response.json({url});
   }
   return Response.json({url:resultUrl(data.id)});
  }catch{return Response.json({url:resultUrl(data.id)})}
 }
 const o=data.snapshot as Snapshot;
 let creating=false;
 try{
  const checkout=await openCheckout(p,m,o,()=>{creating=true});
  const {data:saved,error:save}=await s.from('orders').update({
    checkout_reference:checkout.reference,checkout_url:checkout.url,payment_provider_status:'awaiting_payment'
  }).eq('id',o.id).eq('status','pending').is('checkout_reference',null).select('id').maybeSingle();
  if(save||!saved)throw Error('Unable to save checkout');
  return Response.json({url:checkout.url});
 }catch{
  console.error('[Payments] Checkout creation failed',{order:o.id,provider:p,mayHaveCreated:creating});
  // Once a provider POST was attempted the outcome is ambiguous. Preserve it for recovery.
  const {error}=await s.from('orders').update(creating?{payment_provider_status:'creation_unconfirmed',payment_check_error:'Checkout creation requires verification'}:{status:'failed',payment_provider_status:'creation_failed',payment_check_error:'Unable to create checkout'}).eq('id',o.id).eq('status','pending').is('checkout_reference',null);
  if(error)console.warn('[Payments] Could not record checkout creation outcome',{order:o.id});
  return creating?Response.json({url:resultUrl(o.id)}):Response.json({error:'Unable to start checkout. Check product and coupon availability or contact support.'},{status:502});
 }
}

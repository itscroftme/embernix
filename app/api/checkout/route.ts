import {currentUser,db} from '@/lib/supabase';
import {available,paymentSettings,service,siteUrl,openCheckout,type Snapshot} from '@/lib/payments/core';
import {reconcileOrder,readPaymentOrder,resumeOrder} from '@/lib/payments/reconcile';
import {resolveCheckout,samePrice,type Reservation,type PriceQuote} from '@/lib/payments/checkout-flow';
import {z} from 'zod';
import {creationOutcome,ProviderRequestError} from '@/lib/payments/provider-failure';
export const maxDuration=60;
const money=z.number().int().min(0).max(2147483647);
const input=z.object({productIds:z.array(z.uuid()).min(1).max(50),couponCode:z.string().max(40).nullable().optional(),acceptedTerms:z.literal(true),estimate:z.object({subtotal_cents:money,discount_cents:money}).optional()});
export async function POST(req:Request){
 const cfg=await paymentSettings();
 if(!available(cfg))return Response.json({error:'Checkout is temporarily unavailable.'},{status:503});
 if(req.headers.get('origin')!==siteUrl(cfg.environment))return Response.json({error:'Invalid request origin.'},{status:403});
 const u=await currentUser();if(!u?.email_confirmed_at)return Response.json({error:'Sign in with a verified email to checkout.'},{status:401});
 const parsed=input.safeParse(await req.json().catch(()=>null));if(!parsed.success)return Response.json({error:'Invalid cart or policy acceptance missing.'},{status:400});
 const p=cfg.active_provider,m=cfg.environment,s=service(),ids=[...new Set(parsed.data.productIds)],code=parsed.data.couponCode?.trim().toUpperCase()||null;
 const addonCheck=await s.from('software_addons').select('id').in('id',ids).limit(1);
 if(addonCheck.error)return Response.json({error:'Unable to validate cart.'},{status:503});
 const hasAddons=!!addonCheck.data?.length;
 if(hasAddons&&(m!=='sandbox'||p!=='paddle'))return Response.json({error:'Add-on payments are currently available only in Paddle sandbox.'},{status:400});
 if(hasAddons&&code)return Response.json({error:'Coupons are not supported for add-ons.'},{status:400});
 // A fresh server quote detects edited/deactivated coupons and current product prices even on order reuse.
 let quote:PriceQuote|null=null;
 if(!hasAddons){
  const client=await db();
  const {data,error}=await client.rpc('quote_cart',{p_products:ids,p_code:code});
  if(error||!data)return Response.json({error:error?.message||'Unable to validate cart.'},{status:400});
  quote=data as PriceQuote;
  if(quote.subtotal_cents<=quote.discount_cents||quote.subtotal_cents<0)return Response.json({error:'This cart is not eligible for paid checkout.'},{status:400});
  if(parsed.data.estimate&&(quote.subtotal_cents!==parsed.data.estimate.subtotal_cents||quote.discount_cents!==parsed.data.estimate.discount_cents))
   return Response.json({error:'Cart prices or coupon changed. Review the updated cart.',refresh:true},{status:409});
 }
 const resultUrl=(id:string,changed=false)=>siteUrl(m)+'/checkout/result?order='+id+'&intent='+(changed?'cart':'review');
 let o:Snapshot;
 try{
  const decision=await resolveCheckout<Snapshot>({
   reserve:async()=>{
    const {data,error}=await s.rpc('reserve_configured_payment_checkout',{p_user:u.id,p_provider:p,p_environment:m,p_products:ids,p_code:code,p_expected_revision:cfg.revision});
    if(error)throw Error(error.code==='40001'?'Checkout settings changed. Refresh and try again.':error.message);
    return data as Reservation<Snapshot>;
   },
   read:id=>readPaymentOrder(id,u.id),
   reconcile:(id,cancel)=>reconcileOrder(id,'checkout',u.id,cancel),
   resume:async id=>{const existing=await readPaymentOrder(id,u.id);return existing?resumeOrder(existing):null},
   matches:existing=>{
    const expected=quote??parsed.data.estimate;
    return !expected||samePrice(existing,expected);
   }
  });
  if(decision.kind==='resume')return Response.json({url:decision.url});
  if(decision.kind==='review')return Response.json({url:resultUrl(decision.id,decision.changed)});
  o=decision.snapshot;
 }catch(e){return Response.json({error:e instanceof Error?e.message:'Unable to reserve checkout.'},{status:409})}
 const expected=quote??parsed.data.estimate;
 if(expected&&(o.subtotal_cents!==expected.subtotal_cents||o.discount_cents!==expected.discount_cents)){
  // No provider POST occurred. This reservation can safely be marked failed.
  await s.from('orders').update({status:'failed',payment_provider_status:'creation_failed',payment_check_error:'Cart price changed before checkout'}).eq('id',o.id).eq('status','pending').is('checkout_reference',null);
  return Response.json({error:'Cart prices changed. Review the updated cart.',refresh:true},{status:409});
 }
 let creating=false,reference:string|null=null;
 try{
  const checkout=await openCheckout(p,m,o,()=>{creating=true},async ref=>{
   reference=ref;
   const {data,error}=await s.from('orders').update({checkout_reference:ref,payment_provider_status:'creation_unconfirmed',payment_check_error:'Checkout amount verification pending'})
    .eq('id',o.id).eq('status','pending').is('checkout_reference',null).select('id').maybeSingle();
   if(error||!data)throw Error('Unable to persist checkout reference');
  });
  const update=s.from('orders').update({
    checkout_reference:checkout.reference,checkout_url:checkout.url,payment_provider_status:'awaiting_payment',payment_check_error:null
  }).eq('id',o.id).eq('status','pending');
  const {data:saved,error:save}=await (reference?update.eq('checkout_reference',reference):update.is('checkout_reference',null)).select('id').maybeSingle();
  if(save||!saved)throw Error('Unable to save checkout');
  return Response.json({url:checkout.url});
 }catch(e){
  const outcome=creationOutcome(creating,e,reference!==null);
  console.error('[Payments] Checkout creation failed',{order:o.id,provider:p,outcome,providerCode:e instanceof ProviderRequestError?e.code:null,providerStatus:e instanceof ProviderRequestError?e.status:null,reason:e instanceof ProviderRequestError?'provider_rejected':!creating?'preflight_failed':reference?'reference_received_verification_or_save_failed':'creation_uncertain'});
  const patch=outcome==='creation_failed'?{status:'failed',payment_provider_status:outcome,payment_check_error:'Checkout creation rejected or failed before payment',payment_next_check_at:null}:{payment_provider_status:outcome,payment_check_error:'Checkout creation requires verification'};
  const update=s.from('orders').update(patch).eq('id',o.id).eq('status','pending');
  const {data:recorded,error}=await (reference?update.eq('checkout_reference',reference):update.is('checkout_reference',null)).select('id').maybeSingle();
  if(error||!recorded){console.warn('[Payments] Could not record checkout creation outcome',{order:o.id});return Response.json({url:resultUrl(o.id)});}
  // Show the order-specific recovery/failure page; the cart is retained.
  return Response.json({url:resultUrl(o.id)});
 }
}

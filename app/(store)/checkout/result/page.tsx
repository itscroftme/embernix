import {currentUser,db} from '@/lib/supabase';
import {uuid,service} from '@/lib/payments/core';
import {readPaymentOrder,resumeOrder} from '@/lib/payments/reconcile';
import {CheckoutResult} from '@/components/checkout-result';
import {notFound,redirect} from 'next/navigation';
import '../checkout.css';
import './result.css';

export const metadata={robots:{index:false,follow:false},title:'Order status'};
export default async function Page({searchParams}:{searchParams:Promise<{order?:string;intent?:string}>}){
 const {order,intent}=await searchParams;if(!uuid(order))notFound();
 const u=await currentUser();if(!u)redirect('/sign-in?next='+encodeURIComponent('/checkout/result?order='+order+(intent==='verify'?'&intent=verify':intent==='cart'?'&intent=cart':'')));
 const o=await readPaymentOrder(order,u.id);if(!o)notFound();
 const s=await db();
 const {data:items,error}=await s.from('order_items').select('product_id,addon_id,revoked_at').eq('order_id',order);
 const active=(items??[]).filter(i=>!i.revoked_at);
 const paid=o.status==='paid';
 const pending=o.status==='pending'||(o.status==='failed'&&!!o.checkout_reference);
 let entitlementsReady=false;
 // Only the authenticated order's non-revoked items may be checked.
 // A provider redirect or a browser event cannot bypass this condition.
 if(paid&&!error&&active.length){
  const products=active.flatMap(i=>i.product_id?[i.product_id]:[]);
  const addons=active.flatMap(i=>i.addon_id?[i.addon_id]:[]);
  const {data:owned,error:ownershipError}=await s.from('purchases').select('product_id').eq('user_id',u.id).eq('active',true);
  const ownedIds=new Set((owned??[]).map(p=>p.product_id));
  if(!ownershipError&&products.every(id=>ownedIds.has(id))){
   if(!addons.length)entitlementsReady=true;
   else{
    // Parent IDs are private catalog data. Read only IDs already tied to
    // this user's paid order, and verify downloadable entitlement using RLS RPC.
    const {data:parents,error:parentsError}=await service().from('software_addons').select('id,product_id').in('id',addons);
    if(!parentsError&&parents?.length===new Set(addons).size&&parents.every(p=>ownedIds.has(p.product_id))){
     const checks=await Promise.all([...new Set(parents.map(p=>p.product_id))].map(id=>s.rpc('my_software_addons',{p_product:id})));
     const available=new Set(checks.flatMap(c=>((c.data??[]) as {id:string}[]).map(a=>a.id)));
     entitlementsReady=checks.every(c=>!c.error)&&addons.every(id=>available.has(id));
    }
   }
  }
 }
 return <section className="cp-verify cr-result">
  <CheckoutResult key={order+':'+(intent??'review')} order={order} paid={paid} pending={pending}
   status={o.status} intent={intent==='verify'?'verify':intent==='cart'?'cart':'review'} previousTotal={Math.max(0,(o.subtotal_cents??0)-(o.discount_cents??0))} couponCode={o.coupon_code} providerStatus={o.payment_provider_status} entitlementsReady={entitlementsReady}
   productIds={active.flatMap(i=>i.addon_id?[i.addon_id]:i.product_id?[i.product_id]:[])}
   initialResume={pending?await resumeOrder(o):null}
   initialCanCancel={false}/>
 </section>;
}

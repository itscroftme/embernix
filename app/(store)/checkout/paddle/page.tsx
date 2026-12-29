import {currentUser,db} from '@/lib/supabase';
import {envFor,siteUrl,uuid,assertPaymentEnvironment,providerRequest,type Mode} from '@/lib/payments/core';
import {verifyPaddleAmounts} from '@/lib/payments/paddle-amounts';
import {mayResumePayment} from '@/lib/payments/reconcile';
import {PaddleCheckout} from '@/components/paddle-checkout';
import {notFound,redirect} from 'next/navigation';
import '../checkout.css';

export const metadata={robots:{index:false,follow:false},title:'Checkout'};
export default async function Page({searchParams}:{searchParams:Promise<{order?:string}>}){
 const {order}=await searchParams;if(!uuid(order))notFound();
 const u=await currentUser();if(!u)redirect('/sign-in?next='+encodeURIComponent('/checkout/paddle?order='+order));
 const s=await db();
 const {data:o,error}=await s.from('orders').select('status,provider,provider_environment,checkout_reference,currency,subtotal_cents,discount_cents,total_cents,coupon_code').eq('id',order).eq('user_id',u.id).maybeSingle();
 if(error||!o||o.provider!=='paddle'||!o.checkout_reference)notFound();
 if(o.status!=='pending')redirect('/checkout/result?order='+order+'&intent=review');
 try{await assertPaymentEnvironment(o.provider_environment as Mode)}catch{notFound()}
 if(!await mayResumePayment(order))redirect('/checkout/result?order='+order+'&intent=review');
 const token=envFor('paddle',o.provider_environment as Mode,'CLIENT_TOKEN');if(!token)notFound();
 const {data:items,error:itemError}=await s.from('order_items').select('id,title,price_cents,provider_price_id,product:products(cover_url)').eq('order_id',order).order('id');
 if(itemError||!items?.length)throw Error('Unable to load checkout items.');
 // Verify even directly bookmarked legacy transactions before making them payable.
 let verified=false;
 try{
  const t=await providerRequest('paddle',o.provider_environment as Mode,'/transactions/'+o.checkout_reference);
  const totals=verifyPaddleAmounts(t,{id:order,subtotal_cents:o.subtotal_cents,discount_cents:o.discount_cents,items:items.map(i=>({provider_price_id:i.provider_price_id??''}))});
  verified=t.id===o.checkout_reference&&['draft','ready'].includes(t.status)&&totals.balance===totals.total;
 }catch{}
 if(!verified)redirect('/checkout/result?order='+order+'&intent=review');
 const lines=items.map(i=>{
  const p=i.product as unknown as {cover_url:string|null}|null;
  return {id:i.id,title:i.title,priceCents:i.price_cents,priceId:i.provider_price_id??'',cover:p?.cover_url??null};
 });
 return <section className="cp-page">
  <PaddleCheckout key={o.checkout_reference} token={token} environment={o.provider_environment}
   transaction={o.checkout_reference} successUrl={siteUrl(o.provider_environment as Mode)+'/checkout/result?order='+order+'&intent=verify'}
   order={order} email={u.email??''} items={lines} currency={o.currency}
   subtotalCents={o.subtotal_cents??items.reduce((sum,i)=>sum+i.price_cents,0)} discountCents={o.discount_cents??0} couponCode={o.coupon_code}/>
 </section>;
}

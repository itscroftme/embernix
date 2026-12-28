import {currentUser,db} from '@/lib/supabase';
import {envFor,siteUrl,uuid,assertPaymentEnvironment,type Mode} from '@/lib/payments/core';
import {mayResumePayment} from '@/lib/payments/reconcile';
import {PaddleCheckout} from '@/components/paddle-checkout';
import {notFound,redirect} from 'next/navigation';
export const metadata={robots:{index:false,follow:false},title:'Checkout'};
export default async function Page({searchParams}:{searchParams:Promise<{order?:string}>}){
 const {order}=await searchParams;if(!uuid(order))notFound();const u=await currentUser();if(!u)redirect('/sign-in?next='+encodeURIComponent('/checkout/paddle?order='+order));
 const s=await db();const {data:o}=await s.from('orders').select('status,provider,provider_environment,checkout_reference').eq('id',order).eq('user_id',u.id).maybeSingle();
 if(!o||o.provider!=='paddle'||!o.checkout_reference)notFound();if(o.status!=='pending')redirect('/checkout/result?order='+order);
 try{await assertPaymentEnvironment(o.provider_environment as Mode)}catch{notFound()}
 if(!await mayResumePayment(order))redirect('/checkout/result?order='+order);
 const token=envFor('paddle',o.provider_environment as Mode,'CLIENT_TOKEN');if(!token)notFound();
 return <section className="panel form-stack checkout-card"><h1>Secure checkout</h1><p className="muted">Complete your payment to access your products.</p><PaddleCheckout token={token} environment={o.provider_environment} transaction={o.checkout_reference} successUrl={siteUrl(o.provider_environment as Mode)+'/checkout/result?order='+order}/></section>;
}

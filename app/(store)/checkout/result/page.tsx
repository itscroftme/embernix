import {currentUser,db} from '@/lib/supabase';
import {uuid} from '@/lib/payments/core';
import {readPaymentOrder,resumeOrder} from '@/lib/payments/reconcile';
import {CheckoutResult} from '@/components/checkout-result';
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
export const metadata={robots:{index:false,follow:false},title:'Order status'};
export default async function Page({searchParams}:{searchParams:Promise<{order?:string}>}){
 const {order}=await searchParams;if(!uuid(order))notFound();const u=await currentUser();if(!u)redirect('/sign-in?next='+encodeURIComponent('/checkout/result?order='+order));
 const o=await readPaymentOrder(order,u.id);if(!o)notFound();
 const s=await db();const {data:items}=await s.from('order_items').select('product_id,addon_id').eq('order_id',order);
 const paid=o.status==='paid',pending=o.status==='pending'||(o.status==='failed'&&!!o.checkout_reference);
 const processing=['paid','billed','past_due'].includes(o.payment_provider_status||'');
 return <section className="panel form-stack checkout-card"><h1>{paid?'Purchase complete':pending?(processing?'Payment processing':'Awaiting payment confirmation'):'Order '+o.status}</h1><p className="muted">{paid?'Your payment is confirmed. View your order for purchased items.':pending?'We are checking your payment with the provider. If you paid, do not create another order.':o.status==='cancelled'||o.status==='expired'?'This unpaid checkout has ended. You can start a new checkout from your cart.':'This order is not available for download.'}</p><CheckoutResult order={order} paid={paid} pending={pending} productIds={items?.map(i=>i.addon_id??i.product_id)||[]} initialResume={await resumeOrder(o)} initialCanCancel={o.provider==='paddle'&&o.status==='pending'&&['draft','ready'].includes(o.payment_provider_status||'')}/><Link className="button primary" href={'/account/orders/'+order}>View order</Link><Link href="/products" className="text-link">Continue browsing</Link></section>;
}

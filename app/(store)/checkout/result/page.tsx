import {currentUser,db} from '@/lib/supabase';
import {uuid} from '@/lib/payments/core';
import {CheckoutResult} from '@/components/checkout-result';
import {notFound,redirect} from 'next/navigation';
import Link from 'next/link';
export const metadata={robots:{index:false,follow:false},title:'Order status'};
export default async function Page({searchParams}:{searchParams:Promise<{order?:string}>}){
 const {order}=await searchParams;if(!uuid(order))notFound();const u=await currentUser();if(!u)redirect('/sign-in?next='+encodeURIComponent('/checkout/result?order='+order));
 const s=await db();const {data:o}=await s.from('orders').select('status').eq('id',order).eq('user_id',u.id).maybeSingle();if(!o)notFound();
 const {data:items}=await s.from('order_items').select('product_id').eq('order_id',order);
 const paid=o.status==='paid',pending=o.status==='pending';
 return <section className="panel form-stack checkout-card"><h1>{paid?'Purchase complete':pending?'Awaiting payment confirmation':'Order '+o.status}</h1><p className="muted">{paid?'Your products are available in My purchases.':pending?'We are waiting for confirmation of your payment. If you paid, do not create another order.':'This order is not available for download.'}</p><CheckoutResult paid={paid} pending={pending} productIds={items?.map(i=>i.product_id)||[]}/><Link className="button primary" href={paid?'/account/purchases':'/account/orders/'+order}>{paid?'My purchases':'View order'}</Link><Link href="/products" className="text-link">Continue browsing</Link></section>;
}

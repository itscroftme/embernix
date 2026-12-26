import {currentUser,db} from '@/lib/supabase';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {OrderDetails} from '@/components/order-details';
export default async function CustomerOrder({params}:{params:Promise<{id:string}>}){const u=await currentUser();if(!u)notFound();const s=await db();const {id}=await params;const {data:o}=await s.from('orders').select('id,provider,status,total_cents,subtotal_cents,discount_cents,tax_cents,created_at,currency').eq('id',id).eq('user_id',u.id).maybeSingle();if(!o)notFound();const {data:i,error}=await s.from('order_items').select('id,title,price_cents').eq('order_id',id);if(error)throw new Error(error.message);return <><OrderDetails order={o} items={i||[]}/>{o.provider!=='free'&&['pending','failed'].includes(o.status)&&<Link className="button secondary align-start" href={'/checkout/result?order='+id}>Check payment status</Link>}</>}

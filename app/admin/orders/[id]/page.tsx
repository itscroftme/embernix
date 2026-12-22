import {requireAdmin} from '@/lib/actions';
import {notFound} from 'next/navigation';
import {OrderDetails} from '@/components/order-details';
export default async function AdminOrder({params}:{params:Promise<{id:string}>}){const a=await requireAdmin();if(!a)notFound();const {id}=await params;const [o,i]=await Promise.all([a.s.from('orders').select('*').eq('id',id).maybeSingle(),a.s.from('order_items').select('*').eq('order_id',id)]);if(!o.data)notFound();if(i.error)throw new Error(i.error.message);return <OrderDetails order={o.data} items={i.data||[]} admin/>}

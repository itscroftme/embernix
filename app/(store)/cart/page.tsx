import {available,chosenProvider} from '@/lib/payments/core';
import {catalog} from '@/lib/catalog';
import {currentUser,db} from '@/lib/supabase';
import {CartView} from '@/components/cart-view';
export const metadata={robots:{index:false,follow:false},title:'Shopping cart'};
export default async function Cart(){const {products}=await catalog();const user=await currentUser();let ownedIds:string[]=[];if(user){const s=await db();const {data}=await s.from('purchases').select('product_id').eq('user_id',user.id).eq('active',true);ownedIds=data?.map(p=>p.product_id)||[];}return <CartView products={products} signedIn={!!user} ownedIds={ownedIds} paymentReady={available()} singleCheckout={chosenProvider()==='whop'}/>}

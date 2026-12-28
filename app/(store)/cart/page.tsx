import {publicAddons} from '@/lib/software-addons';
import {available,paymentSettings} from '@/lib/payments/core';
import {catalog} from '@/lib/catalog';
import {currentUser,db} from '@/lib/supabase';
import {CartView} from '@/components/cart-view';
export const metadata={robots:{index:false,follow:false},title:'Shopping cart'};
export default async function Cart(){const {products}=await catalog();const user=await currentUser();let ownedIds:string[]=[];if(user){const s=await db();const {data}=await s.from('purchases').select('product_id').eq('user_id',user.id).eq('active',true);const {data:addons}=await s.rpc('owned_software_addons');ownedIds=[...(data?.map(p=>p.product_id)||[]),...(addons||[])];}const cfg=await paymentSettings();return <CartView products={[...products,...await publicAddons(products)]} signedIn={!!user} ownedIds={ownedIds} paymentReady={available(cfg)} singleCheckout={cfg?.active_provider==='whop'}/>}

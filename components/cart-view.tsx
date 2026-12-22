'use client';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {Trash2,ShoppingCart,ArrowRight,ImageIcon} from 'lucide-react';
import {useCart} from './cart-context';
import {money,productHref,type Product} from '@/lib/types';
import {claimFreeProducts,quoteCart} from '@/lib/actions';
import {toast} from 'sonner';

type Quote={subtotal_cents:number;discount_cents:number;total_cents:number;percent_off:number;code:string|null};

export function CartView({products,signedIn,ownedIds=[],paymentReady=false,singleCheckout=false}:{products:Product[];signedIn:boolean;ownedIds?:string[];paymentReady?:boolean;singleCheckout?:boolean}){

 const {ids,ready,remove,removeMany}=useCart();
 const router=useRouter();
 const [code,setCode]=useState(''),[quoted,setQuoted]=useState<{key:string;value:Quote}|null>(null),[busy,setBusy]=useState(false);

 const selected=products.filter(p=>ids.includes(p.id)&&!ownedIds.includes(p.id)),
 unavailable=ids.filter(
   id=>!ownedIds.includes(id)&&
     !selected.some(p=>p.id===id)
 ),
 total=selected.reduce((sum,p)=>sum+p.price_cents,0),
 key=selected.map(p=>p.id+':'+p.price_cents).sort().join('|'),
 quote=quoted?.key===key?quoted.value:null,
 allFree=selected.length>0&&selected.every(p=>p.price_cents===0);

 useEffect(()=>{
   if(ready&&ids.some(
     id=>ownedIds.includes(id)
   )){
     removeMany(ownedIds);
   }
 },[ready,ids,ownedIds,removeMany]);

 const apply=async()=>{
   if(!code.trim())return;
   if(!signedIn){
     router.push('/sign-in?next=/cart');
     return
   }
   setBusy(true);
   try{
     const r=await quoteCart(selected.map(p=>p.id),code);
     if(r.error||!r.quote){
       setQuoted(null);
       toast.error(r.error||'Coupon unavailable.')
     }else{
       setQuoted({key,value:r.quote});
       toast.success('Coupon applied to estimate')
     }
   }finally{
     setBusy(false)
   }
 };

 const mixed=!allFree&&selected.some(p=>p.price_cents===0),
 limited=singleCheckout&&selected.length>1;

 const checkout=async()=>{
   setBusy(true);
   try{
     const res=await fetch('/api/checkout',{
       method:'POST',
       headers:{'Content-Type':'application/json'},
       body:JSON.stringify({
         productIds:selected.map(p=>p.id),
         couponCode:quote?.code??null
       })
     });
     const data=await res.json();
     if(!res.ok||!data.url){
       toast.error(data.error||'Checkout unavailable.');
       return
     }
     window.location.assign(data.url)
   }catch{
     toast.error('Unable to start checkout.')
   }finally{
     setBusy(false)
   }
 };

 const claim=async()=>{
   setBusy(true);
   try{
     const r=await claimFreeProducts(selected.map(p=>p.id));
     if(r.error){
       toast.error(r.error);
       return
     }
     removeMany(selected.map(p=>p.id));
     toast.success(r.message);
     router.push('/account/purchases');
     router.refresh()
   }finally{
     setBusy(false)
   }
 };

 return <>
   <h1>Shopping cart</h1>

   {unavailable.length>0&&
     <div className="panel cart-notice">
       <p>Some items are no longer available or already owned.</p>
       <button
         className="text-link"
         onClick={()=>removeMany(unavailable)}
       >
         Remove unavailable items
       </button>
     </div>
   }

   {!selected.length?
     <div className="empty cart-empty">
       <ShoppingCart size={36}/>
       <h2>Your cart is empty</h2>
       <Link className="button primary" href="/products">
         Browse products
       </Link>
     </div>
     :
     <div className="cart-layout">
       <section className="cart-items">
         {selected.map(p=>
           <article className="panel cart-item" key={p.id}>
             <Link href={productHref(p)} className="cart-cover">
               {p.cover_url?
                 <img src={p.cover_url} alt=""/>
                 :
                 <ImageIcon/>
               }
             </Link>
             <div>
               <Link className="product-title" href={productHref(p)}>
                 {p.title}
               </Link>
               <p className="muted">{p.category?.name}</p>
             </div>
             <strong>{money(p.price_cents)}</strong>
             <button
               className="icon-link"
               aria-label={'Remove '+p.title}
               onClick={()=>remove(p.id)}
             >
               <Trash2 size={19}/>
             </button>
           </article>
         )}
         <Link className="text-link" href="/products">
           Continue shopping
         </Link>
       </section>

       <section className="panel summary">
         <h2>Order summary</h2>

         <div>
           <span>Subtotal</span>
           <strong>{money(quote?.subtotal_cents??total)}</strong>
         </div>

         {!allFree&&
           <form
             className="coupon-entry"
             onSubmit={e=>{
               e.preventDefault();
               void apply()
             }}
           >
             <label>
               Coupon code
               <input
                 placeholder="Enter code"
                 value={code}
                 onChange={e=>{
                   setCode(e.target.value);
                   setQuoted(null)
                 }}
                 maxLength={40}
               />
             </label>
             <button
               type="submit"
               className="button secondary"
               disabled={busy||!code.trim()}
             >
               Apply
             </button>
           </form>
         }

         {quote&&<>
           <div>
             <span>Discount ({quote.percent_off}%)</span>
             <strong>-{money(quote.discount_cents)}</strong>
           </div>
           <button
             className="text-link"
             onClick={()=>{
               setQuoted(null);
               setCode('')
             }}
           >
             Remove {quote.code}
           </button>
         </>}

         <div className="total">
           <span>{quote?'Estimated total':'Total'}</span>
           <strong>{money(quote?.total_cents??total)}</strong>
         </div>

         {!allFree&&
           <p className="muted">
             {!paymentReady
               ?'Paid checkout is temporarily unavailable.'
               :mixed
               ?'Claim free products separately before checkout.'
               :limited
               ?'Checkout currently supports one product at a time.'
               :'Applicable taxes are calculated at checkout.'
             }
           </p>
         }

         {signedIn?
           allFree?
             <button
               className="button primary full"
               disabled={busy}
               onClick={claim}
             >
               {busy?'Claiming…':'Claim free products'}
             </button>
             :
             <button
               className="button primary full"
               disabled={!paymentReady||busy||mixed||limited||(quote?.total_cents===0)}
               onClick={checkout}
             >
               {busy?'Opening checkout…':'Proceed to checkout'}
             </button>
           :
           <Link
             href="/sign-in?next=/cart"
             className="button primary full"
           >
             {allFree?'Sign in to claim':'Sign in to checkout'}
             <ArrowRight size={18}/>
           </Link>
         }
       </section>
     </div>
   }
 </>
}
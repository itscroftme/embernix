'use client';

import Link from 'next/link';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {Trash2,ShoppingCart,ImageIcon,Minus,Plus,TicketPercent,Check} from 'lucide-react';
import {useCart} from './cart-context';
import {money,productHref,type Product} from '@/lib/types';
import {claimFreeProducts,quoteCart} from '@/lib/actions';
import {toast} from '@/components/site-toast';
import './cart-redesign.css';

function ForwardIcon(){return <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 2L23 10L14 18V13C8 13 4 16 1 21C1 11 5 7 14 7Z"/></svg>}

type Quote={subtotal_cents:number;discount_cents:number;total_cents:number;percent_off:number;code:string|null};

export function CartView({products,signedIn,ownedIds=[],paymentReady=false,singleCheckout=false}:{products:Product[];signedIn:boolean;ownedIds?:string[];paymentReady?:boolean;singleCheckout?:boolean}){

 const {ids,ready,removeMany}=useCart();
 const router=useRouter();
 const [agreed,setAgreed]=useState(false);
 const [code,setCode]=useState(''),[quoted,setQuoted]=useState<{key:string;value:Quote}|null>(null),[busy,setBusy]=useState(false),[restoring,setRestoring]=useState(false);
 const storageKey='embernix-cart-coupon';
 const forgetCoupon=()=>{try{sessionStorage.removeItem(storageKey)}catch{}};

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

 const hasAddons=selected.some(p=>p.addonParentId);
 // Store only the coupon code and cart identity, never trust a persisted monetary quote.
 useEffect(()=>{
   if(!ready||!signedIn||!key||hasAddons||allFree)return;
   let saved:{key?:string;code?:string}|null=null;
   try{saved=JSON.parse(sessionStorage.getItem(storageKey)||'null')}catch{}
   if(saved?.key!==key||typeof saved.code!=='string'||!saved.code.trim()||saved.code.length>40)return;
   let active=true;
   setCode(saved.code);setRestoring(true);
   void quoteCart(selected.map(p=>p.id),saved.code).then(r=>{
    if(!active)return;
    if(r.quote&&!r.error)setQuoted({key,value:r.quote});
    else{setQuoted(null);forgetCoupon();toast.error(r.error||'Coupon is no longer available.')}
   }).catch(()=>{if(active){setQuoted(null);forgetCoupon();toast.error('Unable to restore coupon. Apply it again.')}}).finally(()=>{if(active)setRestoring(false)});
   return ()=>{active=false;setRestoring(false)};
 // The fingerprint contains the selected IDs and prices.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key,ready,signedIn,hasAddons,allFree]);
 const orphanIds=selected.filter(p=>p.addonParentId&&!ownedIds.includes(p.addonParentId)&&!ids.includes(p.addonParentId)).map(p=>p.id);
 useEffect(()=>{if(ready&&orphanIds.length)removeMany(orphanIds)},[ready,orphanIds,removeMany]);
 const apply=async()=>{
   if(hasAddons||busy||restoring)return;
   if(!code.trim())return;
   if(!signedIn){
     router.push('/sign-in?next=/cart');
     return
   }
   setBusy(true);
   try{
     const r=await quoteCart(selected.map(p=>p.id),code);
     if(r.error||!r.quote){
       setQuoted(null);forgetCoupon();
       toast.error(r.error||'Coupon unavailable.')
     }else{
       setQuoted({key,value:r.quote});setCode(r.quote.code??code);
       try{sessionStorage.setItem(storageKey,JSON.stringify({key,code:r.quote.code}))}catch{}
       toast.success('Coupon applied')
     }
   }catch{setQuoted(null);forgetCoupon();toast.error('Unable to apply coupon.')}finally{
     setBusy(false)
   }
 };

 const mixed=!allFree&&selected.some(p=>p.price_cents===0),
 limited=singleCheckout&&(selected.length>1||hasAddons);

 const checkout=async()=>{
   if(!agreed||busy||limited||orphanIds.length||restoring||(!hasAddons&&code.trim()&&!quote))return;
   setBusy(true);
   try{
     const res=await fetch('/api/checkout',{
       method:'POST',
       headers:{'Content-Type':'application/json'},
       body:JSON.stringify({
         productIds:selected.map(p=>p.id),
         couponCode:quote?.code??null,
         estimate:{subtotal_cents:quote?.subtotal_cents??total,discount_cents:quote?.discount_cents??0},
         acceptedTerms:agreed
       })
     });
     const data=await res.json();
     if(!res.ok||!data.url){
       toast.error(data.error||'Checkout unavailable.');
       if(data.refresh){setQuoted(null);forgetCoupon();router.refresh();}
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
   if(!agreed||hasAddons)return;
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

 return <div className="ember-cart">
   <header className="cart-heading"><h1>Shopping cart</h1><p>Review your selected products and complete your order.</p></header>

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

   {!ready?<div className="cart-pending" aria-busy="true"/>:!selected.length?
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
         <div className="panel cart-table-wrap">
           <table className="cart-table">
             <thead><tr><th scope="col">Product</th><th scope="col">Quantity</th><th scope="col">Price</th><th scope="col"><span className="cart-sr">Remove</span></th></tr></thead>
             <tbody>{selected.map(p=><tr key={p.id}>
               <td><div className="cart-product"><Link href={productHref(p)} className="cart-cover">{p.cover_url?<img src={p.cover_url} alt=""/>:<ImageIcon/>}</Link><div><Link className="product-title" href={productHref(p)}>{p.title}</Link><p className="muted">{p.addonParentId?p.summary:p.category?.name}</p></div></div></td>
               <td><div className="cart-quantity" title="One license per product"><button type="button" disabled aria-label="Decrease quantity"><Minus size={16}/></button><span>1</span><button type="button" disabled aria-label="Increase quantity (one license per product)"><Plus size={16}/></button></div></td>
               <td className="cart-price">{money(p.price_cents)}</td>
               <td><button type="button" className="cart-delete" disabled={busy} aria-label={'Remove '+p.title} onClick={()=>removeMany([p.id,...(!ownedIds.includes(p.id)?selected.filter(a=>a.addonParentId===p.id).map(a=>a.id):[])])}><Trash2 size={19}/></button></td>
             </tr>)}</tbody>
           </table>
         </div>
         {!allFree&&!hasAddons&&
           <form
             className="panel cart-coupon"
             onSubmit={e=>{
               e.preventDefault();
               void apply()
             }}
           >
             <label>
               Coupon code
               <span className="cart-coupon-field"><TicketPercent size={18}/><input
                 placeholder="Enter code"
                 value={code}
                 disabled={busy||restoring}
                 onChange={e=>{
                   setCode(e.target.value);
                   setQuoted(null);forgetCoupon()
                 }}
                 maxLength={40}
               /></span>
             </label>
             <button
               type="submit"
               className="button primary"
               disabled={busy||restoring||!code.trim()}
             >
               <Check size={18}/> {restoring?'Checking…':'Apply'}
             </button>
           </form>
         }

       </section>

       <section className="panel summary">
         <h2>Order summary</h2>

         <div>
           <span>Subtotal</span>
           <strong>{money(quote?.subtotal_cents??total)}</strong>
         </div>

         {!allFree&&<div><span>Discount{quote?` (${quote.percent_off}%)`:''}</span><strong>{(quote?.discount_cents??0)>0?`-${money(quote!.discount_cents)}`:'$0.00'}</strong></div>}
         {!quote&&!!code.trim()&&!hasAddons&&<button type="button" disabled={restoring||busy} className="text-link" onClick={()=>{setCode('');forgetCoupon()}}>Clear coupon</button>}
         {quote&&<>
           <button
             className="text-link"
             onClick={()=>{
               setQuoted(null);
               setCode('');forgetCoupon()
             }}
           >
             Remove {quote.code}
           </button>
         </>}

         <div className="total">
           <span>{quote?'Estimated total':'Total due today'}</span>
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

         {hasAddons?<p className="muted">{singleCheckout?'Add-ons require Paddle checkout.':'Coupons and free add-on claims are not supported yet.'}</p>:null}
         {signedIn?
           allFree?
             <button
               className="button primary full"
               disabled={busy||!agreed||hasAddons}
               onClick={claim}
             >
               {busy?'Claiming…':'Claim free products'}
             </button>
             :
             <button
               className="button primary full"
               disabled={!!orphanIds.length||!agreed||!paymentReady||busy||restoring||mixed||limited||(!hasAddons&&!!code.trim()&&!quote)||(quote?.total_cents===0)}
               onClick={checkout}
             >
               <ForwardIcon/> {busy?'Opening checkout…':'Proceed to checkout'}
             </button>
           :
           <Link
             href="/sign-in?next=/cart"
             className="button primary full"
           >
             <ForwardIcon/> {allFree?'Sign in to claim':'Sign in to checkout'}
           </Link>
         }
         <label className="cart-terms">
           <input type="checkbox" checked={agreed} onChange={e=>setAgreed(e.target.checked)} disabled={busy}/>
           <span>I agree to the <Link href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</Link> and <Link href="/refunds" target="_blank" rel="noopener noreferrer">Refund Policy</Link>.</span>
         </label>
       </section>
     </div>
   }
 </div>
}
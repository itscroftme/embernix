'use client';
import Script from 'next/script';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import Link from 'next/link';
import {ArrowLeft,Minus,Plus,Package} from 'lucide-react';
import {checkoutTotals,checkoutMatchesOrder,type CheckoutTotals} from '@/lib/payments/checkout-display';
import {advanceCheckoutReadiness,checkoutReady,checkoutPresentation,initialCheckoutReadiness} from '@/lib/payments/checkout-loading';

type Item={id:string;title:string;priceCents:number;priceId:string;cover:string|null};
type PaddleEvent={name:string;data?:{transaction_id?:string}};
type PaddleInstance={
 Environment:{set:(mode:'sandbox')=>void};
 Initialize:(options:{token:string;eventCallback:(event:PaddleEvent)=>void;checkout:{settings:Settings}})=>void;
 Update:(options:{eventCallback:(event:PaddleEvent)=>void})=>void;
 Checkout:{open:(options:{transactionId:string;customer?:{email:string};settings:Settings})=>void;close:()=>void};
};
type Settings={successUrl:string;displayMode:'inline';variant:'one-page';frameTarget:string;frameInitialHeight:string;frameStyle:string;theme:'light';allowLogout:boolean;showAddDiscounts:boolean};
type Props={token:string;environment:string;transaction:string;successUrl:string;order:string;email:string;items:Item[];currency:string;subtotalCents:number;discountCents:number;couponCode?:string|null};
let initialized:{instance:PaddleInstance;token:string;environment:string}|null=null;
const price=(amount:number,currency:string)=>new Intl.NumberFormat('en-US',{style:'currency',currency}).format(amount);

export function PaddleCheckout({token,environment,transaction,successUrl,order,email,items,currency,subtotalCents,discountCents,couponCode}:Props){
 const [totals,setTotals]=useState<CheckoutTotals|null>(null);
 const [loaded,setLoaded]=useState(false);
 const [error,setError]=useState(false);
 const [priceMismatch,setPriceMismatch]=useState(false);
 const [scriptReady,setScriptReady]=useState(false);
 const opened=useRef(false);
 useEffect(()=>{
  if(!scriptReady)return;
  const paddle=(window as unknown as {Paddle?:PaddleInstance}).Paddle;
  if(!paddle){setError(true);return;}
  // The SDK can only be initialized once per document. A settings change
  // requires a fresh document so an existing SDK never uses the wrong mode.
  if(initialized?.instance===paddle&&(initialized.token!==token||initialized.environment!==environment)){
   window.location.reload();return;
  }
  let active=true,blocked=false;
  let readiness=initialCheckoutReadiness;
  // Use a taller initial frame on mobile; Paddle retains control of its
  // subsequent height. Keep the target in normal flow throughout loading.
  const mobile=window.matchMedia('(max-width: 800px)').matches;
  const settings:Settings={successUrl,displayMode:'inline',variant:'one-page',frameTarget:'cp-paddle-frame',frameInitialHeight:mobile?'900':'480',frameStyle:'display:block;width:100%;min-width:312px;max-width:100%;background-color:transparent;border:none;',theme:'light',allowLogout:false,showAddDiscounts:false};
  const eventCallback=(event:PaddleEvent)=>{
   if(!active||!event||blocked)return;
   if(event.data?.transaction_id&&event.data.transaction_id!==transaction)return;
   const next=checkoutTotals(event,transaction);
   if(event.name==='checkout.completed'||event.name.startsWith('checkout.payment.'))return;
   if(event.name==='checkout.error'||event.name==='checkout.closed'){
    blocked=true;setLoaded(false);setError(true);return;
   }
   if(next){
    if(!checkoutMatchesOrder(next,currency,subtotalCents,discountCents)){
     blocked=true;setPriceMismatch(true);setLoaded(false);setError(true);
     try{paddle.Checkout.close()}catch{}
     return;
    }
    setTotals(next);
   }
   readiness=advanceCheckoutReadiness(readiness,event.name,!!next);
   if(checkoutReady(readiness)){setLoaded(true);setError(false);}
   // SuccessUrl takes the buyer to the backend verification screen.
   // No browser event grants ownership, changes order status, or trusts totals.
  };
  try{
   if(initialized?.instance===paddle)paddle.Update({eventCallback});
   else{
    if(environment==='sandbox')paddle.Environment.set('sandbox');
    paddle.Initialize({token,eventCallback,checkout:{settings}});
    initialized={instance:paddle,token,environment};
   }
   opened.current=true;
   paddle.Checkout.open({transactionId:transaction,...(email?{customer:{email}}:{}),settings});
  }catch{setError(true);}
  return ()=>{
   active=false;
   if(opened.current){opened.current=false;try{paddle.Checkout.close();}catch{}}
  };
 },[scriptReady,token,environment,transaction,successUrl,email,currency,subtotalCents,discountCents]);
 useEffect(()=>{
  if(loaded||error)return;
  const timer=window.setTimeout(()=>setError(true),25000);
  return ()=>window.clearTimeout(timer);
 },[loaded,error]);
 const {visible,pending}=checkoutPresentation(loaded,totals!==null,error);
 const code=totals?.currency??currency;
 const subtotal=totals?.subtotal??subtotalCents/100;
 const discount=totals?.discount??discountCents/100;
 const total=totals?.balance;
 return <div className="cp-grid" data-checkout-loading={pending}>
  {pending&&<span className="cp-sr-only" role="status">Loading checkout</span>}
  <aside className="cp-summary" aria-label="Order summary" aria-busy={pending}>
   <div className="cp-summary-body" aria-hidden={pending} inert={pending}>
   <header className="cp-brand-row">
    <img className="cp-brand-mark" src="/mark.svg" width={30} height={30} alt="Embernix"/>
    <Link href="/cart" className="cp-back" aria-label="Back to cart"><ArrowLeft size={16} aria-hidden="true"/>Back</Link>
   </header>
   <div className="cp-total-heading">
    <span>Pay to Embernix</span>
    <div>{total===undefined&&<span className="cp-sr-only">Total before tax: </span>}<strong>{price(total??(subtotal-discount),code)}</strong><small>{code}</small></div>
   </div>
   <div className="cp-items">
    {items.map(item=><div className="cp-item" key={item.id}>
     <span className="cp-cover">{item.cover?<img src={item.cover} alt="" width={72} height={64}/>:<Package size={22}/>}</span>
     <div className="cp-item-copy">
      <strong>{item.title}</strong>
      <span className="cp-quantity" role="img" aria-label="Quantity: 1, locked">
       <Minus size={14} aria-hidden="true"/><span aria-hidden="true">1</span><Plus size={14} aria-hidden="true"/>
      </span>
     </div>
     <span className="cp-item-price">{price(totals?.itemSubtotals[item.priceId]??item.priceCents/100,totals?.itemSubtotals[item.priceId]!==undefined?code:currency)}</span>
    </div>)}
   </div>
   <dl className="cp-totals">
    <div><dt>Subtotal</dt><dd>{price(subtotal,code)}</dd></div>
    {discount>0&&<div><dt>Discount{couponCode&&<small className="cp-coupon-code">{couponCode}</small>}</dt><dd>−{price(discount,code)}</dd></div>}
    <div><dt>Tax</dt><dd>{totals?price(totals.tax,code):'Calculated at checkout'}</dd></div>
    {!!totals?.credit&&<div><dt>Credit</dt><dd>−{price(totals.credit,code)}</dd></div>}
   </dl>
   <nav className="cp-policy" aria-label="Policies">
    <Link href="/terms" target="_blank" rel="noopener noreferrer">Terms</Link>
    <Link href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</Link>
    <Link href="/refunds" target="_blank" rel="noopener noreferrer">Refunds</Link>
   </nav>
   </div>
   {pending&&<div className="cp-summary-loading cp-skeleton" aria-hidden="true" data-discounted={discountCents>0} style={{'--cp-sk-items':Math.max(1,items.length)} as CSSProperties}>
    <div className="cp-sk-brand"><span className="cp-sk-mark"/><span className="cp-sk-back"/></div>
    <div className="cp-sk-total"/>
    <div className="cp-sk-summary-items"/>
    <div className="cp-sk-summary-totals"/>
    <div className="cp-sk-policy"/>
   </div>}
  </aside>
  <section className="cp-payment" aria-label="Payment">
   <Script src="https://cdn.paddle.com/paddle/v2/paddle.js" onReady={()=>setScriptReady(true)} onError={()=>setError(true)}/>
   <div className="cp-form" data-pending={!visible} aria-busy={pending}>
    <div className="cp-paddle-frame" aria-hidden={!visible} inert={!visible}/>
    {pending&&<div className="cp-loading cp-skeleton" aria-hidden="true">
     <div className="cp-sk-methods"><span/><span/><span/></div>
     <div className="cp-sk-field"/>
     <div className="cp-sk-card"/>
     <div className="cp-sk-field"/>
     <div className="cp-sk-button"/>
     <div className="cp-sk-footer"/>
    </div>}
   </div>
   {error&&<div className="cp-payment-error" role="status">
    <p>{priceMismatch?'Checkout amount could not be verified. Return to cart before paying.':'Checkout could not load or was closed.'}</p>
    {priceMismatch&&<Link className="cp-action" href="/cart">Return to cart</Link>}
    <Link className="cp-action" href={'/checkout/result?order='+order+'&intent=review'}>Check payment status</Link>
   </div>}
  </section>
 </div>;
}

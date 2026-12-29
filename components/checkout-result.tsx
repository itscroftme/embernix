'use client';
import {track} from './store-analytics';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {Clock3,AlertCircle,CheckCircle2,ArrowLeft} from 'lucide-react';
import {useCart} from './cart-context';
import {PaymentStatusActions} from './payment-status-actions';

function VerificationLoader(){
 return <div className="cp-verification-content" role="status" aria-live="polite">
  <span className="cp-logo-spinner" aria-hidden="true"><img src="/mark.svg" alt="" width={40} height={40}/></span>
  <span>Verifying your payment</span>
 </div>;
}
const usd=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
export function CheckoutResult({order,paid,pending,status,intent,previousTotal,couponCode,providerStatus,entitlementsReady,productIds,initialResume,initialCanCancel}:{order:string;paid:boolean;pending:boolean;status:string;intent:'verify'|'cart'|'review';previousTotal:number;couponCode:string|null;providerStatus:string|null;entitlementsReady:boolean;productIds:string[];initialResume:string|null;initialCanCancel:boolean}){
 const {ready,removeMany}=useCart();
 const router=useRouter(),redirected=useRef(false),tracked=useRef(false);
 const [recovery,setRecovery]=useState(intent!=='verify');
 const [accessWait,setAccessWait]=useState(true);
 useEffect(()=>{
  if(paid&&!tracked.current){tracked.current=true;track('paid','/checkout/result',order);}
  if(paid&&entitlementsReady&&ready&&!redirected.current){
   redirected.current=true;removeMany(productIds);router.replace('/account/purchases');
  }
 },[paid,entitlementsReady,ready,productIds,removeMany,order,router]);
 useEffect(()=>{
  if(!pending||intent!=='verify')return;
  const timer=window.setTimeout(()=>setRecovery(true),25000);
  return ()=>window.clearTimeout(timer);
 },[pending,order,intent]);
 useEffect(()=>{
  if(!paid||entitlementsReady)return;
  let count=0;const timer=window.setInterval(()=>{if(++count>3){window.clearInterval(timer);setAccessWait(false);return}router.refresh()},3000);
  return ()=>window.clearInterval(timer);
 },[paid,entitlementsReady,router]);
 if(paid&&(entitlementsReady||(intent==='verify'&&accessWait)))return <VerificationLoader/>;
 if(pending)return <>
  {!recovery?<VerificationLoader/>:<div className="cp-recovery">
   <img className="cp-recovery-mark" src="/mark.svg" alt="Embernix" width={32} height={32}/>
   <Clock3 className="cp-recovery-icon" size={30} aria-hidden="true"/>
   <h1>{intent==='cart'?'Previous checkout needs attention':initialResume&&intent!=='verify'?'Checkout incomplete':'Payment pending'}</h1>
   <p>{intent==='cart'?'Your cart changed. The previous order must be resolved before opening a new checkout.':providerStatus==='creation_unconfirmed'?'We could not confirm that checkout was created. Check the order before trying again.':'Check the order before attempting another payment.'}</p>
   {intent==='cart'&&<div className="cp-previous-order"><span>Previous amount before tax</span><strong>{usd(previousTotal)}</strong>{couponCode&&<small>Coupon: {couponCode}</small>}</div>}
  </div>}
  <div className={recovery?'cp-recovery-controls':''} hidden={!recovery}>
   <PaymentStatusActions order={order} pending={pending} initialResume={initialResume} initialCanCancel={initialCanCancel} checkoutVariant={true} changedCart={intent==='cart'} />
   <div className="cp-recovery-links"><Link href={'/account/orders/'+order}>View order</Link><Link href="/support">Support</Link></div>
  </div>
 </>;
 const retry=['cancelled','expired','failed'].includes(status);
 return <div className="cp-recovery">
  <img className="cp-recovery-mark" src="/mark.svg" alt="Embernix" width={32} height={32}/>
  {paid?<CheckCircle2 className="cp-recovery-icon" size={30} aria-hidden="true"/>:<AlertCircle className="cp-recovery-icon" size={30} aria-hidden="true"/>}
  <h1>{paid?'Payment confirmed':status==='expired'?'Checkout expired':status==='cancelled'?'Checkout cancelled':status==='failed'?'Payment failed':status==='refunded'?'Payment refunded':status==='disputed'?'Payment disputed':'Order status'}</h1>
  {paid&&<p>Purchase access is being prepared. You can view your order without paying again.</p>}
  {retry&&<Link href="/cart" className="cp-action"><ArrowLeft size={16}/> Return to cart</Link>}
  {paid&&<button type="button" className="cp-action" onClick={()=>router.refresh()}>Check purchase access</button>}
  <div className="cp-recovery-links"><Link href={'/account/orders/'+order}>View order</Link><Link href="/support">Support</Link></div>
 </div>;
}

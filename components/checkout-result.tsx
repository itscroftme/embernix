'use client';
import {track} from './store-analytics';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {useCart} from './cart-context';
import {PaymentStatusActions} from './payment-status-actions';

function VerificationLoader(){
 return <div className="cp-verification-content" role="status" aria-live="polite">
  <span className="cp-logo-spinner" aria-hidden="true"><img src="/mark.svg" alt="" width={40} height={40}/></span>
  <span>Verifying your payment</span>
 </div>;
}

export function CheckoutResult({order,paid,pending,status,entitlementsReady,productIds,initialResume,initialCanCancel}:{order:string;paid:boolean;pending:boolean;status:string;entitlementsReady:boolean;productIds:string[];initialResume:string|null;initialCanCancel:boolean}){
 const {ready,removeMany}=useCart();
 const router=useRouter(),redirected=useRef(false),tracked=useRef(false);
 const [recovery,setRecovery]=useState(false);
 useEffect(()=>{
  if(paid&&!tracked.current){tracked.current=true;track('paid','/checkout/result',order);}
  if(paid&&entitlementsReady&&ready&&!redirected.current){
   redirected.current=true;
   removeMany(productIds);
   router.replace('/account/purchases');
  }
 },[paid,entitlementsReady,ready,productIds,removeMany,order,router]);
 useEffect(()=>{
  if(!pending)return;
  const timer=window.setTimeout(()=>setRecovery(true),25000);
  return ()=>window.clearTimeout(timer);
 },[pending,order]);
 const redirecting=paid&&entitlementsReady;
 if(redirecting)return <VerificationLoader/>;
 if(pending)return <>
  {!recovery?<VerificationLoader/>:<div className="cp-recovery">
   <h1>Payment not confirmed yet</h1>
   <p>If you already paid, do not create another order.</p>
   <Link href={'/account/orders/'+order} className="cp-secondary">View order</Link>
  </div>}
  <div className={recovery?'cp-recovery-controls':''} hidden={!recovery}>
   <PaymentStatusActions order={order} pending={pending} initialResume={initialResume} initialCanCancel={initialCanCancel}/>
  </div>
 </>;
 return <div className="cp-recovery">
  <h1>{paid?'Payment confirmed':status==='expired'?'Checkout expired':status==='cancelled'?'Checkout cancelled':status==='failed'?'Payment failed':'Order '+status}</h1>
  {paid&&<p>Your purchase access could not be verified. View your order or contact support.</p>}
  {!paid&&['cancelled','expired','failed'].includes(status)&&<Link href="/cart" className="cp-action">Return to cart</Link>}
  {paid&&<button type="button" className="cp-action" onClick={()=>router.refresh()}>Check purchase access</button>}
  <Link className="cp-secondary" href={'/account/orders/'+order}>View order</Link>
  <Link className="cp-secondary" href="/support">Contact support</Link>
 </div>;
}

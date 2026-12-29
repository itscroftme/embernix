'use client';
import {track} from './store-analytics';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {ArrowLeft,CircleAlert,CircleCheck,CircleX,Clock,Receipt,TimerOff} from 'lucide-react';
import {useCart} from './cart-context';
import {PaymentStatusActions} from './payment-status-actions';

function VerificationLoader({label='Verifying payment',description='Please wait while we confirm your payment.'}:{label?:string;description?:string}){
 return <div className="cp-verification-content" role="status" aria-live="polite">
  <span className="cp-logo-spinner" aria-hidden="true"><img src="/mark.svg" alt="" width={40} height={40}/></span>
  <h1>{label}</h1>
  <p>{description}</p>
 </div>;
}
const usd=(n:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
function OrderSummary({order,amount,couponCode,changedCart=false}:{order:string;amount:number;couponCode:string|null;changedCart?:boolean}){
 return <dl className="cr-summary" aria-label={changedCart?'Previous order summary':'Order summary'}>
  <div><dt>Order</dt><dd title={order}>#{order.slice(0,8).toUpperCase()}</dd></div>
  <div><dt>{changedCart?'Previous amount before tax':'Amount before tax'}</dt><dd>{usd(amount)}</dd></div>
  {couponCode&&<div><dt>Coupon</dt><dd>{couponCode}</dd></div>}
 </dl>;
}
export function CheckoutResult({order,paid,pending,status,intent,previousTotal,couponCode,providerStatus,entitlementsReady,productIds,initialResume,initialCanCancel}:{order:string;paid:boolean;pending:boolean;status:string;intent:'verify'|'cart'|'review';previousTotal:number;couponCode:string|null;providerStatus:string|null;entitlementsReady:boolean;productIds:string[];initialResume:string|null;initialCanCancel:boolean}){
 const {ready,removeMany}=useCart();
 const router=useRouter(),redirected=useRef(false),tracked=useRef(false);
 const [recovery,setRecovery]=useState(intent!=='verify'||providerStatus==='creation_unconfirmed');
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
 if(paid&&(entitlementsReady||(intent==='verify'&&accessWait)))return <VerificationLoader label="Payment confirmed" description="Preparing your purchases."/>;
 const creationUnconfirmed=providerStatus==='creation_unconfirmed';
 const creationFailed=providerStatus==='creation_failed';
 const summary=<OrderSummary order={order} amount={previousTotal} couponCode={couponCode} changedCart={intent==='cart'}/>;
 const viewOrder='/account/orders/'+order;
 if(pending)return <>
  {!recovery&&!creationUnconfirmed?<VerificationLoader/>:<div className="cr-content">
   <Clock className="cr-status-icon cr-pending" aria-hidden="true" size={40} strokeWidth={1.8}/>
   <h1>{intent==='cart'?'Previous checkout needs attention':creationUnconfirmed?'Checkout not confirmed':initialResume&&intent!=='verify'?'Checkout incomplete':'Payment pending'}</h1>
   <p>{intent==='cart'?'Your cart changed. Resolve the previous order before opening a new checkout.':creationUnconfirmed?'We couldn’t confirm that checkout opened. Check its status before trying again.':initialResume?'You can continue your existing checkout.':'Your payment hasn’t been confirmed yet. Check its status before trying again.'}</p>
   {summary}
  </div>}
  <div className="cr-controls" hidden={!recovery&&!creationUnconfirmed}>
   <PaymentStatusActions order={order} pending={pending} initialResume={initialResume} initialCanCancel={initialCanCancel} checkoutVariant={true} changedCart={intent==='cart'} autoCheck={intent==='verify'&&!creationUnconfirmed} />
  </div>
 </>;
 const retry=['cancelled','expired','failed'].includes(status);
 const Icon=paid?CircleCheck:status==='expired'?TimerOff:status==='cancelled'?CircleX:status==='failed'||status==='disputed'?CircleAlert:Receipt;
 const tone=paid?'cr-success':status==='failed'||status==='disputed'?'cr-error':'cr-neutral';
 const title=paid?'Payment confirmed':status==='expired'?'Checkout expired':status==='cancelled'?'Checkout cancelled':status==='failed'?(creationFailed?'Checkout couldn’t start':'Payment failed'):status==='refunded'?'Payment refunded':status==='disputed'?'Payment disputed':'Order status';
 const description=paid?'Purchase access is being prepared. You can view your order without paying again.':status==='failed'?(creationFailed?'No payment was initiated for this order. Return to your cart to try again.':'Your payment could not be completed.'):status==='expired'?'Your checkout session has expired.':status==='cancelled'?'Your checkout has been cancelled.':status==='refunded'?'View your order for refund details.':status==='disputed'?'View your order or contact support for assistance.':'View your order for the latest details.';
 return <div className="cr-content">
  <Icon className={'cr-status-icon '+tone} aria-hidden="true" size={40} strokeWidth={1.8}/>
  <h1>{title}</h1>
  <p>{description}</p>
  {summary}
  <div className="cr-action-row">
   {retry&&<Link href="/cart" className="cr-button cr-primary"><ArrowLeft size={16} aria-hidden="true"/> Return to cart</Link>}
   {paid&&<button type="button" className="cr-button cr-primary" onClick={()=>router.refresh()}>Check purchase access</button>}
   <Link href={viewOrder} className={'cr-button '+(retry||paid?'cr-secondary':'cr-primary')}>View order</Link>
  </div>
  <div className="cr-quiet-actions"><Link href="/support">Contact support</Link></div>
 </div>;
}

'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {toast} from '@/components/site-toast';
type Result={status:string;providerStatus:string|null;resumeUrl:string|null;canCancel?:boolean;message:string;error?:boolean};
export function PaymentStatusActions({order,pending,admin=false,initialResume=null,initialCanCancel=false,checkoutVariant=false,changedCart=false,autoCheck=true}:{order:string;pending:boolean;admin?:boolean;initialResume?:string|null;initialCanCancel?:boolean;checkoutVariant?:boolean;changedCart?:boolean;autoCheck?:boolean}){
 const router=useRouter(),busy=useRef(false);
 const [working,setWorking]=useState<'check'|'cancel'|null>(null);
 const [resume,setResume]=useState(initialResume),[canCancel,setCanCancel]=useState(initialCanCancel);
 const [confirm,setConfirm]=useState(false);
 const alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 const check=useCallback(async(action:'check'|'cancel'='check',manual=false)=>{
  if(!pending)return;
  if(busy.current){if(manual)toast.info('Payment status is already being checked. Try again shortly.');return;}
  busy.current=true;if(manual)setWorking(action);
  try{
   const response=await fetch('/api/checkout/status',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({order,action,admin})});
   const data=await response.json() as Result;
   if(!response.ok)throw Error('Could not check payment.');
   if(!alive.current)return;
   setResume(data.resumeUrl);if(typeof data.canCancel==='boolean')setCanCancel(data.canCancel);setConfirm(false);
   if(manual){
    if(data.error)toast.error(data.message);
    else if(data.status==='paid')toast.success('Payment verified.');
    else if(data.status==='cancelled'||data.status==='expired')toast.success(data.message);
    else toast.info(data.message);
   }
   if(!['pending','failed'].includes(data.status)||manual)router.refresh();
  }catch{if(manual&&alive.current)toast.error('Could not verify payment. Try again later.')}
  finally{busy.current=false;if(alive.current)setWorking(null)}
 },[order,admin,pending,router]);
 useEffect(()=>{
  if(!pending||admin||!autoCheck)return;
  let count=0;
  void check();
  const timer=setInterval(()=>{if(++count>6){clearInterval(timer);return}if(!document.hidden)void check()},15_000);
  return()=>clearInterval(timer);
 },[pending,admin,check,autoCheck]);
 if(!pending)return null;
 if(checkoutVariant){
  const canResume=!!resume&&!changedCart;
  const cancelFirst=changedCart&&canCancel;
  const checkLabel=working==='check'?'Checking…':'Check status';
  return <div className="cr-recovery-actions">
   {canCancel&&confirm?<div className="cr-confirm">
    <p>Cancel only if you have not paid. Paddle must confirm cancellation.</p>
    <div className="cr-action-row">
     <button className="cr-button cr-primary" disabled={!!working} type="button" onClick={()=>void check('cancel',true)}>{working==='cancel'?'Cancelling…':'Confirm cancellation'}</button>
     <button className="cr-button cr-secondary" disabled={!!working} type="button" onClick={()=>setConfirm(false)}>Keep checkout</button>
    </div>
   </div>:<>
    <div className="cr-action-row">
     {cancelFirst?<button className="cr-button cr-primary" type="button" disabled={!!working} onClick={()=>setConfirm(true)}>Cancel previous checkout</button>:canResume&&resume?<a className="cr-button cr-primary" href={resume}>Resume checkout</a>:<button className="cr-button cr-primary" type="button" disabled={!!working} aria-busy={!!working} onClick={()=>void check('check',true)}>{checkLabel}</button>}
     <Link className="cr-button cr-secondary" href={'/account/orders/'+order}>View order</Link>
    </div>
    <div className="cr-quiet-actions">
     {(cancelFirst||canResume)&&<button type="button" disabled={!!working} aria-busy={!!working} onClick={()=>void check('check',true)}>{checkLabel}</button>}
     {canCancel&&!cancelFirst&&<button type="button" disabled={!!working} onClick={()=>setConfirm(true)}>Cancel unpaid checkout</button>}
     <a href="/cart">Back to cart</a>
     <Link href="/support">Contact support</Link>
    </div>
   </>}
  </div>;
 }
 return <div className="form-stack">
  <button className="button secondary" type="button" disabled={!!working} aria-busy={!!working} onClick={()=>void check('check',true)}>{working==='check'?'Checking payment…':'Recheck payment'}</button>
  {!admin&&resume&&<a className="button primary" href={resume}>Resume checkout</a>}
  {!admin&&canCancel&&!confirm&&<button className="button secondary" type="button" disabled={!!working} onClick={()=>setConfirm(true)}>Cancel unpaid checkout</button>}
  {!admin&&canCancel&&confirm&&<div className="form-stack"><p className="muted">Cancel this checkout only if you have not completed payment. The provider must confirm cancellation.</p><button className="button secondary" disabled={!!working} type="button" onClick={()=>void check('cancel',true)}>{working==='cancel'?'Cancelling…':'Confirm cancellation'}</button><button className="button secondary" type="button" disabled={!!working} onClick={()=>setConfirm(false)}>Keep checkout</button></div>}
 </div>;
}

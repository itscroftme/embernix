import 'server-only';
import {assertPaymentEnvironment,envFor,mode,providerRequest,safeWhopCheckout,service,type Mode,type Provider} from './core';
import {fulfillPaddle,fulfillWhop,adverse} from './webhooks';
import {verifyPaddleAmounts} from './paddle-amounts';
import {discoverPaddleOrder,discoveryQuery} from './paddle-discovery';
import {matchingPaddleReference,ProviderRequestError} from './provider-failure';
import {cancellablePaddle,EXPIRY_MS,nextCheckMs,recoveryEvent} from './recovery-policy';

type Order={id:string;user_id:string;provider:Provider;provider_environment:Mode;status:string;created_at:string;checkout_reference:string|null;checkout_url:string|null;coupon_code:string|null;subtotal_cents:number;discount_cents:number;payment_provider_status:string|null;payment_check_token:string|null;payment_review:string|null;payment_check_error:string|null;payment_checked_at:string|null;payment_check_until:string|null};
export type CheckResult={status:string;providerStatus:string|null;resumeUrl:string|null;canCancel?:boolean;message:string;error?:boolean};
type Source='customer'|'admin'|'scheduled'|'checkout';
const eligible=(o:Order)=>o.status==='pending'||(o.status==='failed'&&!!o.checkout_reference);
export async function readPaymentOrder(id:string,userId?:string):Promise<Order|null>{
 let q=service().from('orders').select('*').eq('id',id);
 if(userId)q=q.eq('user_id',userId);
 const {data,error}=await q.maybeSingle();if(error)throw Error('Unable to read order');
 return data as Order|null;
}
export async function mayResumePayment(id:string){
 const {data,error}=await service().rpc('payment_order_can_resume',{p_order:id});
 return !error&&data===true;
}
async function resume(o:Order){
 if(o.status!=='pending'||!o.checkout_reference||o.payment_review||o.payment_check_error||!['draft','ready','checkout_open','awaiting_payment'].includes(o.payment_provider_status||''))return null;
 if(!await mayResumePayment(o.id))return null;
 if(o.provider==='paddle')return '/checkout/paddle?order='+o.id;
 try{return o.checkout_url?safeWhopCheckout(o.checkout_url).href:null}catch{return null}
}
async function result(o:Order,message:string,error=false,canCancel?:boolean):Promise<CheckResult>{
 return {status:o.status,providerStatus:o.payment_provider_status,resumeUrl:await resume(o),canCancel:canCancel===undefined?undefined:o.provider==='paddle'&&o.status==='pending'&&canCancel,message,error};
}
async function bindReference(o:Order,reference:string,url?:string){
 if(o.checkout_reference&&o.checkout_reference!==reference)throw Error('Checkout reference mismatch');
 if(!o.checkout_reference){
  const {data,error}=await service().from('orders').update({checkout_reference:reference,...(url?{checkout_url:url}:{})}).eq('id',o.id).is('checkout_reference',null).eq('status','pending').select('id').maybeSingle();
  if(error||(!data&&(await readPaymentOrder(o.id))?.checkout_reference!==reference))throw Error('Unable to bind checkout reference');
  o.checkout_reference=reference;
 }
}
async function findPaddle(o:Order){
 if(o.checkout_reference){
  if(!/^txn_[a-z0-9]+$/.test(o.checkout_reference))throw Error('Invalid checkout reference');
  return providerRequest('paddle',o.provider_environment,'/transactions/'+o.checkout_reference);
 }
 // A create request may have succeeded before the app lost its response. Never invent a second charge.
 if(Date.now()-Date.parse(o.created_at)<120_000)return null;
 const t=await discoverPaddleOrder(o.id,o.created_at,after=>providerRequest('paddle',o.provider_environment,'/transactions?'+discoveryQuery(after),undefined,undefined,undefined,true));
 if(!t)return null;
 if(!matchingPaddleReference(t,o.id))throw Error('Invalid discovered transaction');
 await bindReference(o,t.id);
 return providerRequest('paddle',o.provider_environment,'/transactions/'+t.id);
}
async function checkPaddle(o:Order,source:Source,cancel:boolean){
 const t=await findPaddle(o);
 if(!t)return {providerStatus:'creation_unconfirmed',message:'Checkout creation is still unconfirmed. No matching transaction was found. Contact support if this persists.'};
 if(t.id!==o.checkout_reference||t.custom_data?.embernix_order_id!==o.id||t.subscription_id!==null||t.collection_mode!=='automatic')throw Error('Transaction does not match order');
 const m=o.provider_environment;
 if(t.status==='completed'){
  // Late recovery must not grant a previously adjusted payment. Use a fresh adjustment listing,
  // not the old completion snapshot. Fail closed on incomplete scans.
  const adjustments=await providerRequest('paddle',m,'/adjustments?'+new URLSearchParams({transaction_id:t.id,per_page:'30'}));
  if(!Array.isArray(adjustments)||adjustments.length>=30||adjustments.some(a=>a.transaction_id!==t.id))throw Error('Adjustment verification requires review');
  if(adjustments.some(a=>a.action==='chargeback')){
   await adverse('paddle',m,t.id,'reconcile:disputed:'+t.id,'disputed');
   return {providerStatus:'disputed',message:'Payment is disputed.'};
  }
  if(adjustments.some(a=>a.action==='refund'&&a.status==='approved'&&a.type==='full')){
   await adverse('paddle',m,t.id,'reconcile:refunded:'+t.id,'refunded');
   return {providerStatus:'refunded',message:'Payment was refunded.'};
  }
  if(adjustments.some(a=>a.status!=='rejected')){
   return {providerStatus:'adjustment_review',review:'Provider adjustment requires review',message:'Payment adjustments require manual review.'};
  }
  await fulfillPaddle(t,m,recoveryEvent('paddle',t.id),o.id,t.id);
  return {providerStatus:'completed',message:'Payment verified.'};
 }
 if(t.status==='canceled')return {providerStatus:'canceled',terminal:'cancelled',message:'Checkout was cancelled.'};
 const expired=source==='scheduled'&&Date.now()-Date.parse(o.created_at)>=EXPIRY_MS;
 if(cancel||expired){
  if(!cancellablePaddle(t)){
   if(cancel&&!['draft','ready'].includes(t.status))return {providerStatus:String(t.status),message:'The provider cannot safely cancel this checkout. Payment may be processing.',canCancel:false};
  }else{
   const updated=await providerRequest('paddle',m,'/transactions/'+t.id,{status:'canceled'},undefined,'PATCH');
   if(updated.id!==t.id||updated.custom_data?.embernix_order_id!==o.id||updated.status!=='canceled')throw Error('Cancellation not confirmed');
   return {providerStatus:'canceled',terminal:expired&&!cancel?'expired':'cancelled',message:expired&&!cancel?'Unused checkout expired.':'Checkout cancelled.'};
  }
 }
 if(['draft','ready'].includes(t.status)){
  const {data:items,error}=await service().from('order_items').select('provider_price_id').eq('order_id',o.id);
  if(error||!items?.length)throw Error('Checkout items unavailable');
  const totals=verifyPaddleAmounts(t,{id:o.id,subtotal_cents:o.subtotal_cents,discount_cents:o.discount_cents,items:items.map(i=>({provider_price_id:i.provider_price_id??''}))});
  // Never reopen a partial or credited payment. Failed card attempts may be retried on the same verified transaction.
  if(totals.balance!==totals.total)return {providerStatus:'processing',message:'Payment is processing.'};
 }
 return {providerStatus:['draft','ready','paid','billed','past_due'].includes(t.status)?t.status:'unknown',message:cancel?'The provider cannot safely cancel this checkout. Payment may be processing.':'Payment has not completed.',canCancel:cancellablePaddle(t)};
}
async function checkWhop(o:Order){
 const m=o.provider_environment,account=envFor('whop',m,'ACCOUNT_ID');
 if(!account)throw Error('Whop account unavailable');
 const params=new URLSearchParams({account_id:account,created_after:new Date(Date.parse(o.created_at)-120_000).toISOString(),status:'paid',first:'100'});
 // Bounded scan. Never conclude an order failed from an incomplete result.
 const matches:any[]=[];let exhausted=false;
 for(let page=0;page<2;page++){
  const listing=await providerRequest('whop',m,'/payments?'+params);
  if(!Array.isArray(listing.data)||typeof listing.page_info?.has_next_page!=='boolean')throw Error('Payment listing unavailable');
  matches.push(...listing.data.filter((t:any)=>t.metadata?.order_id===o.id&&(!o.checkout_reference||t.checkout_configuration_id===o.checkout_reference)));
  if(!listing.page_info.has_next_page){exhausted=true;break}
  if(!listing.page_info.end_cursor)throw Error('Payment listing incomplete');
  params.set('after',listing.page_info.end_cursor);
 }
 if(!exhausted||matches.length>1)throw Error('Whop payment search requires review');
 if(!matches.length){
  // Existing configuration can be resumed; lack of a payment isn't proof of expiration.
  return {providerStatus:o.checkout_reference?'checkout_open':'creation_unconfirmed',message:'No completed payment found.'};
 }
 const id=matches[0].id;
 if(typeof id!=='string'||!/^pay_[a-zA-Z0-9]+$/.test(id))throw Error('Invalid payment reference');
 const t=await providerRequest('whop',m,'/payments/'+id);
 if(t.metadata?.order_id!==o.id||t.account_id!==account||!/^ch_[a-zA-Z0-9]+$/.test(t.checkout_configuration_id))throw Error('Payment does not match order');
 await bindReference(o,t.checkout_configuration_id);
 await fulfillWhop(t,m,recoveryEvent('whop',id),o.id,id);
 return {providerStatus:'paid',message:'Payment verified.'};
}
export async function reconcileOrder(id:string,source:Source,userId?:string,cancel=false):Promise<CheckResult>{
 let o=await readPaymentOrder(id,userId);if(!o)throw Error('Order not found');
 if(!eligible(o))return result(o,'Order status is up to date.');
 await assertPaymentEnvironment(o.provider_environment);
 const s=service();
 const {data,error}=await s.rpc('claim_payment_check',{p_order:id,p_environment:o.provider_environment,p_scheduled:source==='scheduled'});
 if(error)throw Error('Unable to reserve payment check');
 if(!data){
  o=await readPaymentOrder(id,userId)??o;
  if(!eligible(o))return result(o,'Order status is up to date.');
  if(!o.checkout_reference&&Date.now()-Date.parse(o.created_at)<120_000)
   return result(o,'Checkout creation is being verified. Check again in about two minutes.');
  if(o.payment_check_until&&Date.parse(o.payment_check_until)>Date.now())
   return result(o,'A status check is already in progress.');
  return result(o,'Status was checked recently. Try again in a few seconds.');
 }
 o=data as Order;
 let failed=false;
 let canCancel=false;
 let message='Payment status checked.';
 let patch:Record<string,unknown>={};
 try{
  const checked=o.provider==='paddle'?await checkPaddle(o,source,cancel):await checkWhop(o);
  const state=checked as {providerStatus:string;message:string;terminal?:string;review?:string;canCancel?:boolean};
  message=state.message;canCancel=state.canCancel===true;
  patch={payment_provider_status:state.providerStatus,payment_check_error:null,...(state.terminal?{status:state.terminal}:{}),...(state.review?{payment_review:state.review}:{})};
 }catch(e){
  failed=true;message='Payment could not be verified. Please try again later or contact support.';
  patch={payment_check_error:'Provider verification or recovery requires attention'};
  // Only fixed, non-sensitive diagnostic categories in public-facing order records.
  console.warn('[Payments] Reconciliation blocked',{order:id,provider:o.provider,source,reason:'verification_failed',providerCode:e instanceof ProviderRequestError?e.code:null});
 }
 const next=new Date(Date.now()+nextCheckMs(Date.now()-Date.parse(o.created_at),failed)).toISOString();
 // A concurrent webhook may have settled the order. Update only still-unsettled rows.
 const {error:save}=await s.from('orders').update({...patch,payment_next_check_at:next}).eq('id',id).eq('payment_check_token',o.payment_check_token).in('status',['pending','failed']);
 if(save)throw Error('Unable to update recovery diagnostics');
 const {error:release}=await s.from('orders').update({payment_check_token:null,payment_check_until:null}).eq('id',id).eq('payment_check_token',o.payment_check_token);
 if(release)throw Error('Unable to release payment check');
 const settled=await readPaymentOrder(id,userId);if(!settled)throw Error('Order unavailable');
 return result(settled,message,failed,canCancel);
}
export async function resumeOrder(o:Order){
 return resume(o);
}
export async function scheduledPayments(){
 const m=await mode();if(!m)throw Error('Payment mode unavailable');await assertPaymentEnvironment(m);
 const {data,error}=await service().from('orders').select('id').eq('provider_environment',m).or('status.eq.pending,and(status.eq.failed,checkout_reference.not.is.null)').in('provider',['paddle','whop']).or('payment_next_check_at.is.null,payment_next_check_at.lte.'+new Date().toISOString()).order('payment_next_check_at',{ascending:true,nullsFirst:true}).order('created_at').limit(8);
 if(error)throw Error('Unable to read pending orders');
 const results=await Promise.allSettled((data??[]).map(o=>reconcileOrder(o.id,'scheduled')));
 return {checked:results.length,paid:results.filter(r=>r.status==='fulfilled'&&r.value.status==='paid').length,errors:results.filter(r=>r.status==='rejected'||r.status==='fulfilled'&&r.value.error).length};
}

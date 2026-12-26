import 'server-only';
import {cents,whopMoney,envFor,providerRequest,service,uuid,type Mode,type Provider} from './core';
export async function complete(p:Provider,m:Mode,event:string,order:string,reference:string,checkout:string,currency:string,subtotal:number,discount:number,tax:number,total:number,items:unknown[]){
 const s=service();const {error}=await s.rpc('complete_paid_order',{p_order:order,p_provider:p,p_environment:m,p_event:event,p_payment:reference,p_checkout:checkout,p_currency:currency,p_subtotal:subtotal,p_discount:discount,p_tax:tax,p_total:total,p_items:items});
 if(error){await s.from('orders').update({payment_review:'Payment verification requires review'}).eq('id',order).eq('provider',p).eq('provider_environment',m);throw Error(error.message)}
}
export async function adverse(p:Provider,m:Mode,id:string,event:string,state:string){const {data,error}=await service().rpc('review_paid_order',{p_provider:p,p_environment:m,p_payment:id,p_event:event,p_state:state});if(error||data==='unmatched')throw Error(error?.message||'Payment not found yet')}
export async function paddleEvent(e:any,m:Mode){
 const d=e.data, event=e.event_id;if(typeof event!=='string'||!d)throw Error('Invalid event');
 if(e.event_type==='transaction.completed'){
  const order=d.custom_data?.embernix_order_id;if(!uuid(order))return;
  const t=await providerRequest('paddle',m,'/transactions/'+encodeURIComponent(d.id));
  await fulfillPaddle(t,m,event,order,d.id);
 }else if(['adjustment.created','adjustment.updated'].includes(e.event_type)){
  if(!d.transaction_id)return;
  const t=await providerRequest('paddle',m,'/transactions/'+encodeURIComponent(d.transaction_id));if(!uuid(t.custom_data?.embernix_order_id))return;
  if(d.action==='chargeback')await adverse('paddle',m,t.id,event,'disputed');
  else if(d.action==='refund'&&d.status==='approved'){
   if(typeof d.id!=='string'||!/^adj_[a-z0-9]+$/.test(d.id))throw Error('Invalid adjustment');
   const a=await providerRequest('paddle',m,'/adjustments/'+encodeURIComponent(d.id));
   if(a.id!==d.id||a.transaction_id!==t.id||a.action!=='refund'||a.status!=='approved')throw Error('Adjustment not verified');
   if(a.type==='full')await adverse('paddle',m,t.id,event,'refunded');
   else {
    if(!Array.isArray(a.items)||!Array.isArray(t.details?.line_items))throw Error('Missing adjustment items');
    const prices:string[]=[];let manual=false;
    for(const item of a.items){
     if(item.type!=='full'){manual=true;continue;}
     const matches=t.details.line_items.filter((line:any)=>line.id===item.item_id);
     if(matches.length!==1||typeof matches[0].price_id!=='string'||matches[0].quantity!==1)throw Error('Refund line mapping mismatch');
     prices.push(matches[0].price_id);
    }
    const {data,error}=await service().rpc('apply_paddle_item_refund',{p_environment:m,p_payment:t.id,p_adjustment:a.id,p_prices:[...new Set(prices)],p_manual:manual||prices.length===0});
    if(error||data==='unmatched')throw Error(error?.message||'Payment not found yet');
   }
  }
  else if(['chargeback_reverse','chargeback_warning'].includes(d.action))await adverse('paddle',m,t.id,event,'manual review');
 }
}
export async function whopEvent(e:any,m:Mode,event:string){
 const d=e.data;if(!d||!event)throw Error('Invalid event');
 if(e.type==='payment.succeeded'){
  if(typeof d.id!=='string')throw Error('Invalid payment');
  const t=await providerRequest('whop',m,'/payments/'+encodeURIComponent(d.id));const order=t.metadata?.order_id;if(!uuid(order))return;
  await fulfillWhop(t,m,event,order,d.id);
 }else if(['refund.created','refund.updated','dispute.created','dispute.updated'].includes(e.type)){
  if(typeof d.payment_id!=='string')return;
  const t=await providerRequest('whop',m,'/payments/'+encodeURIComponent(d.payment_id));if(!uuid(t.metadata?.order_id)||t.account_id!==envFor('whop',m,'ACCOUNT_ID'))return;
  if(e.type==='dispute.created')await adverse('whop',m,t.id,event,'disputed');
  else if(e.type==='dispute.updated')await adverse('whop',m,t.id,event,'manual review');
  else if(d.status==='succeeded')await adverse('whop',m,t.id,event,whopMoney(t.refunded_amount,true)>=whopMoney(t.total)?'refunded':'manual review');
 }
}

// Both authenticated webhooks and server-side reconciliation use these same validators and RPC.
export async function fulfillPaddle(t:any,m:Mode,event:string,order:string,reference:string){
 if(t.id!==reference||t.status!=='completed'||t.custom_data?.embernix_order_id!==order||t.subscription_id!==null)throw Error('Transaction not verified');
 const total=t.details.totals;
 if(cents(total.balance)!==0||cents(total.credit)!==0||cents(total.grand_total)!==cents(total.total))throw Error('Unexpected payment balance or credit');
 if(t.details.adjusted_totals?.total!=null&&cents(t.details.adjusted_totals.total)!==cents(total.total))throw Error('Adjusted payment requires review');
 await complete('paddle',m,event,order,t.id,t.id,t.currency_code,cents(total.subtotal),cents(total.discount),cents(total.tax),cents(total.total),t.items.map((i:any)=>({price_id:i.price.id,quantity:i.quantity})));
}
export async function fulfillWhop(t:any,m:Mode,event:string,order:string,reference:string){
 if(t.status!=='paid'||t.id!==reference||t.metadata?.order_id!==order||t.account_id!==envFor('whop',m,'ACCOUNT_ID')||t.billing_reason!=='one_time'||t.tax_behavior==='inclusive')throw Error('Payment not verified');
 const subtotal=whopMoney(t.subtotal),total=whopMoney(t.total),tax=whopMoney(t.tax_amount,true);
 const discount=subtotal+tax-total;
 if(discount<0||t.line_items.reduce((n:number,i:any)=>n+whopMoney(i.subtotal),0)!==subtotal)throw Error('Unexpected Whop totals');
 if(whopMoney(t.refunded_amount,true)>0||t.dispute_created_at||t.auto_refunded===true)throw Error('Payment already refunded or disputed');
 await complete('whop',m,event,order,t.id,t.checkout_configuration_id,t.currency?.toUpperCase(),subtotal,discount,tax,total,t.line_items.map((i:any)=>({price_id:i.variant_id,quantity:i.quantity})));
}

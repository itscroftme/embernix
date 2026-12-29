import assert from 'node:assert/strict';
import test from 'node:test';
import {resolveCheckout,samePrice} from '../lib/payments/checkout-flow.ts';
import {verifyPaddleAmounts} from '../lib/payments/paddle-amounts.ts';
import {checkoutMatchesOrder} from '../lib/payments/checkout-display.ts';
function scenario({kind='conflict',provider='paddle',after='cancelled',throws=false,match=true,resume='/checkout/paddle?order=old',review=null}={}){
 let status='pending',reserved=0;
 const calls=[];
 const out={calls,ops:{
  reserve:async()=>{reserved++;calls.push('reserve');return reserved===1?{kind,id:'old'}:{kind:'new',id:'new',snapshot:{id:'new',discount_cents:400}}},
  read:async()=>({status,provider,payment_review:review,subtotal_cents:1999,discount_cents:0}),
  reconcile:async(id,cancel)=>{calls.push(['reconcile',id,cancel]);if(throws)throw Error('timeout');status=after},
  resume:async()=>{calls.push('resume');return resume},
  matches:()=>match
 }};
 return out;
}
test('new discounted order created only after provider-confirmed cancellation',async()=>{
 const s=scenario();assert.deepEqual(await resolveCheckout(s.ops),{kind:'new',snapshot:{id:'new',discount_cents:400}});
 assert.deepEqual(s.calls,['reserve',['reconcile','old',true],'reserve']);
});
test('exact pending order goes directly to checkout',async()=>{
 const s=scenario({kind:'reuse',after:'pending'});
 assert.deepEqual(await resolveCheckout(s.ops),{kind:'resume',url:'/checkout/paddle?order=old'});
 assert.deepEqual(s.calls,['reserve',['reconcile','old',false],'resume']);
});
test('changed coupon value on same code cannot resume stale pricing',async()=>{
 const s=scenario({kind:'reuse',match:false});
 assert.equal((await resolveCheckout(s.ops)).kind,'new');assert.deepEqual(s.calls[1],['reconcile','old',true]);
});
for(const status of ['pending','failed','paid','refunded','disputed']){
 test('never replace '+status,async()=>{
  const s=scenario({after:status});assert.deepEqual(await resolveCheckout(s.ops),{kind:'review',id:'old',changed:true});assert.equal(s.calls.length,2);
 });
}
test('timeout preserves previous order',async()=>{
 const s=scenario({throws:true});assert.equal((await resolveCheckout(s.ops)).kind,'review');assert.equal(s.calls.length,2);
});
test('Whop and reviewed orders are never automatically cancelled',async()=>{
 for(const variant of [{provider:'whop'},{review:'manual review'}]){
  const s=scenario({...variant,after:'pending'});assert.equal((await resolveCheckout(s.ops)).kind,'review');assert.deepEqual(s.calls[1],['reconcile','old',false]);
 }
});
test('exact order cancelled at provider opens a fresh reservation',async()=>{
 const s=scenario({kind:'reuse',after:'cancelled'});assert.equal((await resolveCheckout(s.ops)).kind,'new');
});
test('bounded conflicts',async()=>{
 const s=scenario();s.ops.reserve=async()=>({kind:'conflict',id:'old'});
 await assert.rejects(resolveCheckout(s.ops,2),/still being resolved/);
});
test('price equality requires both subtotal and discount',()=>{
 const o={status:'pending',provider:'paddle',subtotal_cents:1999,discount_cents:400};
 assert.equal(samePrice(o,{subtotal_cents:1999,discount_cents:400}),true);
 assert.equal(samePrice(o,{subtotal_cents:1999,discount_cents:0}),false);
});
const expected={id:'order',subtotal_cents:1999,discount_cents:400,items:[{provider_price_id:'pri_frost'}]};
const t={id:'txn_frost',custom_data:{embernix_order_id:'order'},collection_mode:'automatic',subscription_id:null,currency_code:'USD',items:[{price:{id:'pri_frost'},quantity:1}],details:{totals:{subtotal:'1999',discount:'400',tax:'0',total:'1599',credit:'0',grand_total:'1599',balance:'1599'}}};
test('20% coupon reaches provider as $15.99 before tax',()=>{
 assert.deepEqual(verifyPaddleAmounts(t,expected),{tax:0,total:1599,balance:1599});
 const taxed=structuredClone(t);Object.assign(taxed.details.totals,{tax:'160',total:'1759',grand_total:'1759',balance:'1759'});
 assert.equal(verifyPaddleAmounts(taxed,expected).total,1759);
});
for(const [name,mutate] of Object.entries({missingCoupon:x=>{x.details.totals.discount='0'},wrongTotal:x=>{x.details.totals.total='1999'},wrongCurrency:x=>{x.currency_code='EUR'},wrongItem:x=>{x.items[0].price.id='pri_other'},wrongOrder:x=>{x.custom_data.embernix_order_id='other'},wrongQuantity:x=>{x.items[0].quantity=2},credit:x=>{x.details.totals.credit='100'}})){
 test('reject '+name,()=>{const value=structuredClone(t);mutate(value);assert.throws(()=>verifyPaddleAmounts(value,expected))});
}
test('browser totals guard rejects stale $19.99 display',()=>{
 const v={currency:'USD',subtotal:19.99,discount:4,tax:0,total:15.99,credit:0,balance:15.99,itemSubtotals:{}};
 assert.equal(checkoutMatchesOrder(v,'USD',1999,400),true);
 assert.equal(checkoutMatchesOrder({...v,discount:0,total:19.99,balance:19.99},'USD',1999,400),false);
});

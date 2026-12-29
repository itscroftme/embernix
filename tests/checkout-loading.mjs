import assert from 'node:assert/strict';
import test from 'node:test';
import {initialCheckoutReadiness,advanceCheckoutReadiness,checkoutReady,checkoutPresentation} from '../lib/payments/checkout-loading.ts';
import {checkoutTotals,checkoutMatchesOrder} from '../lib/payments/checkout-display.ts';
const initial=initialCheckoutReadiness;
const event={name:'checkout.loaded',data:{transaction_id:'txn_frost',currency_code:'USD',totals:{subtotal:19.99,discount:4,tax:0,total:15.99,credit:0,balance:15.99}}};
const valid=(e)=>{const totals=checkoutTotals(e,'txn_frost');return !!totals&&checkoutMatchesOrder(totals,'USD',1999,400);};
test('first render: both skeletons active',()=>assert.deepEqual(checkoutPresentation(false,false,false),{visible:false,pending:true}));
test('one verified loaded event reveals both immediately',()=>{
 const state=advanceCheckoutReadiness(initial,event.name,valid(event));
 assert.equal(checkoutReady(state),true);
 assert.deepEqual(checkoutPresentation(checkoutReady(state),true,false),{visible:true,pending:false});
});
test('loaded without totals keeps both columns loading until verified update',()=>{
 const first=advanceCheckoutReadiness(initial,'checkout.loaded',false);
 assert.equal(checkoutReady(first),false);
 const next=advanceCheckoutReadiness(first,'checkout.updated',true);
 assert.equal(checkoutReady(next),true);
});
test('verified update before loaded still waits for loaded event',()=>{
 const first=advanceCheckoutReadiness(initial,'checkout.updated',true);
 assert.equal(checkoutReady(first),false);
 assert.equal(checkoutReady(advanceCheckoutReadiness(first,'checkout.loaded',false)),true);
});
test('wrong transaction and missing coupon cannot reveal',()=>{
 const wrongTransaction={...event,data:{...event.data,transaction_id:'txn_other'}};
 const wrongDiscount={...event,data:{...event.data,totals:{...event.data.totals,discount:0,total:19.99,balance:19.99}}};
 for(const invalid of [wrongTransaction,wrongDiscount]){
  const state=advanceCheckoutReadiness(initial,invalid.name,valid(invalid));
  assert.equal(checkoutReady(state),false);
 }
});
test('error or timeout replaces skeleton and conceals payment frame',()=>{
 for(const ready of [false,true]){
  assert.deepEqual(checkoutPresentation(ready,ready,true),{visible:false,pending:false});
 }
});
test('ready flag alone cannot expose unverified summary',()=>assert.deepEqual(checkoutPresentation(true,false,false),{visible:false,pending:true}));
test('later ordinary events preserve readiness, no coupon loading flicker',()=>{
 const state=advanceCheckoutReadiness(initial,'checkout.loaded',true);
 assert.equal(checkoutReady(advanceCheckoutReadiness(state,'checkout.updated',false)),true);
});

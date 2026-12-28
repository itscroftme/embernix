import assert from 'node:assert/strict';
import {checkoutTotals} from '../lib/payments/checkout-display.ts';
const transaction='txn_test';
const event={name:'checkout.updated',data:{transaction_id:transaction,currency_code:'USD',
 items:[{price_id:'pri_test',totals:{subtotal:24.99}}],
 totals:{subtotal:24.99,discount:2,tax:1.50,total:24.49,credit:0,balance:24.49}}};
const result=checkoutTotals(event,transaction);
assert.equal(result.total,24.49);
assert.equal(result.tax,1.50);
assert.equal(result.discount,2);
assert.equal(result.itemSubtotals.pri_test,24.99);
assert.equal(checkoutTotals(event,'txn_wrong'),null);
assert.equal(checkoutTotals({data:{}},transaction),null);
assert.equal(checkoutTotals(null,transaction),null);
assert.equal(checkoutTotals({...event,data:{...event.data,totals:{...event.data.totals,total:'2449'}}},transaction),null);
assert.equal(checkoutTotals({...event,data:{...event.data,totals:{...event.data.totals,tax:-1}}},transaction),null);
assert.equal(checkoutTotals({...event,data:{...event.data,totals:{...event.data.totals,credit:24.49,balance:0}}},transaction).balance,0);
console.log('Checkout totals: 10 checks passed.');

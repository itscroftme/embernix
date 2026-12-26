import test from 'node:test';
import assert from 'node:assert/strict';
import {cancellablePaddle,nextCheckMs,EXPIRY_MS,recoveryEvent} from '../lib/payments/recovery-policy.ts';
const unpaid={status:'ready',collection_mode:'automatic',subscription_id:null,payments:[],details:{totals:{total:'1999',balance:'1999',credit:'0'}}};
test('only verified unused automatic checkout is cancellable',()=>{assert.equal(cancellablePaddle(unpaid),true);assert.equal(cancellablePaddle({...unpaid,status:'draft'}),true)});
for(const [name,change] of Object.entries({completed:{status:'completed'},paid:{status:'paid'},manual:{collection_mode:'manual'},subscription:{subscription_id:'sub_1'},attempted:{payments:[{status:'error'}]},unknownPayments:{payments:null},partial:{details:{totals:{total:'1999',balance:'999',credit:'0'}}},credit:{details:{totals:{total:'1999',balance:'1999',credit:'100'}}},unknownTotals:{details:{}},malformed:{details:{totals:{total:'NaN',balance:'NaN',credit:'0'}}}})){
 test('never cancel '+name,()=>assert.equal(cancellablePaddle({...unpaid,...change}),false));
}
test('bounded retries and deterministic deduplication',()=>{assert.equal(EXPIRY_MS,172800000);assert.equal(nextCheckMs(1000),30000);assert.equal(nextCheckMs(3600000),300000);assert.equal(nextCheckMs(EXPIRY_MS),3600000);assert.equal(nextCheckMs(EXPIRY_MS,true),300000);assert.equal(recoveryEvent('paddle','txn_x'),'reconcile:paddle:txn_x');assert.notEqual(recoveryEvent('whop','txn_x'),recoveryEvent('paddle','txn_x'))});

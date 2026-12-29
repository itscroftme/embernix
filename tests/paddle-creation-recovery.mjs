import assert from 'node:assert/strict';
import test from 'node:test';
import {ProviderRequestError,creationOutcome,paddleTransactionBody,matchingPaddleReference} from '../lib/payments/provider-failure.ts';
import {discoverPaddleOrder,discoveryQuery} from '../lib/payments/paddle-discovery.ts';
const order={id:'order',items:[{provider_price_id:'pri_frost'}],discount_cents:400,coupon_code:'EXAMPLE'};
test('discount request matches Paddle custom discount schema',()=>{
 const payload=paddleTransactionBody(order);
 assert.deepEqual(payload,{items:[{price_id:'pri_frost',quantity:1}],currency_code:'USD',collection_mode:'automatic',custom_data:{embernix_order_id:'order'},discount:{type:'flat',amount:'400',description:'Embernix coupon EXAMPLE',recur:false}});
 assert.equal('discount' in paddleTransactionBody({...order,discount_cents:0,coupon_code:null}),false);
});
const body={error:{type:'request_error',code:'invalid_field',errors:[{field:'discount.currency_code',message:'private payload'},{field:'invalid email@address'}]},meta:{request_id:'1234-5678'}};
test('definitive structured 400 creation rejection becomes failed',()=>{
 const e=new ProviderRequestError('paddle','POST','/transactions',400,body);
 assert.equal(creationOutcome(true,e),'creation_failed');
 assert.equal(e.code,'invalid_field');assert.deepEqual(e.fields,['discount.currency_code']);assert.equal(e.requestId,'1234-5678');
 assert.equal(JSON.stringify(e).includes('private payload'),false);
});
test('unknown outcome remains protected',()=>{
 for(const error of [new Error('timeout'),new ProviderRequestError('paddle','POST','/transactions',400,null),
 new ProviderRequestError('paddle','POST','/transactions',500,body),new ProviderRequestError('paddle','POST','/transactions',429,body),
 new ProviderRequestError('whop','POST','/checkout_configurations',400,body),new ProviderRequestError('paddle','PATCH','/transactions',400,body)]){
  assert.equal(creationOutcome(true,error),'creation_unconfirmed');
 }
 assert.equal(creationOutcome(false,new Error('price')),'creation_failed');
 assert.equal(creationOutcome(true,new ProviderRequestError('paddle','POST','/transactions',400,body),true),'creation_unconfirmed');
});
test('a reference is retained only for the matching one-off automatic transaction',()=>{
 const id='txn_'+'a'.repeat(26),t={id,custom_data:{embernix_order_id:'order'},collection_mode:'automatic',subscription_id:null};
 assert.equal(matchingPaddleReference(t,'order'),id);
 assert.equal(matchingPaddleReference(t,'other'),null);
 assert.equal(matchingPaddleReference({...t,subscription_id:'sub_abc'},'order'),null);
});
const created='2026-12-29T12:01:30Z';
const row=(id,time)=>({id,created_at:time,custom_data:{embernix_order_id:id}});
const page=(rows,has_more=false,next=null)=>({data:rows,meta:{pagination:{has_more,next}}});
const later=row('other','2026-12-29T12:05:00Z'),match=row('order','2026-12-29T12:02:00Z'),earlier=row('earlier','2026-12-29T11:58:00Z');
test('documented cursor search finds matching order on second page',async()=>{
 const seen=[];const found=await discoverPaddleOrder('order',created,async after=>{seen.push(after);return after?page([match,earlier]):page([later],true,'https://sandbox-api.paddle.com/transactions?after=txn_abc')});
 assert.equal(found,match);assert.deepEqual(seen,[null,'txn_abc']);
 assert.equal(discoveryQuery('txn_abc').get('order_by'),'created_at[DESC]');
});
test('no matches returns null only after range scanned',async()=>{
 assert.equal(await discoverPaddleOrder('order',created,async()=>page([later,earlier],true,'https://api.paddle.com/transactions?after=abc')),null);
 await assert.rejects(discoverPaddleOrder('order',created,async()=>page([later],true,'https://api.paddle.com/transactions?after=abc'),1),/requires review/);
});
test('duplicates, invalid cursors and incomplete envelopes fail closed',async()=>{
 await assert.rejects(discoverPaddleOrder('order',created,async()=>page([match,match])),/Multiple/);
 await assert.rejects(discoverPaddleOrder('order',created,async()=>({data:[match]})),/Incomplete/);
 await assert.rejects(discoverPaddleOrder('order',created,async()=>page([later],true,null)),/cursor/);
 await assert.rejects(discoverPaddleOrder('order',created,async()=>page([earlier,match])),/order/);
});

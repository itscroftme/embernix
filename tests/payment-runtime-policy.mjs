import assert from 'node:assert/strict';
import {parsePaymentSettings,isMode,isProvider} from '../lib/payments/runtime-policy.ts';
const good={environment:'sandbox',active_provider:'paddle',checkout_enabled:false,revision:0};
assert.deepEqual(parsePaymentSettings(good),good);
assert.deepEqual(parsePaymentSettings({...good,environment:'live',active_provider:'whop',checkout_enabled:true,revision:2}),{environment:'live',active_provider:'whop',checkout_enabled:true,revision:2});
for(const bad of [null,{}, {...good,environment:'test'}, {...good,active_provider:'stripe'}, {...good,checkout_enabled:'true'}, {...good,revision:-1}, {...good,revision:1.2}, {...good,revision:2147483648}])assert.equal(parsePaymentSettings(bad),null);
assert.equal(isMode('live'),true);assert.equal(isProvider('whop'),true);
console.log('Payment settings policy: 12 checks passed.');

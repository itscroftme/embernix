import assert from 'node:assert/strict';
import {safeAuthReturn,guestRedirect,protectedPage} from '../lib/auth-route-policy.ts';
const confirmed={email_confirmed_at:'2026-12-28T00:00:00Z'};
const unconfirmed={email_confirmed_at:null};
for(const path of ['/account','/account/orders/123','/admin/tickets?page=2','/checkout/paddle?order=abc','/cart','/products/tebex','/'])assert.equal(safeAuthReturn(path),path);
for(const path of [null,undefined,[],{},'https://evil.example','//evil.example','/\\evil.example','/\t/evil.example','/sign-in','/sign-up?next=/cart','/forgot-password','/verify-email','/reset-password','/auth/callback','/api/checkout','/_next/static','/SIGN-IN/','/sign%2din','/%2573ign-in','/products/../sign-in','/%2f/evil.example','/%252f/evil.example','/bad%','/a%00b'])assert.equal(safeAuthReturn(path),'/account');
for(const mode of ['sign-in','sign-up','forgot-password','verify-email']){
 assert.equal(guestRedirect(mode,confirmed,null),'/account');
 assert.equal(guestRedirect(mode,confirmed,'/cart'),'/cart');
 assert.equal(guestRedirect(mode,null,'/cart'),null);
}
assert.equal(guestRedirect('verify-email',unconfirmed,null),null);
assert.equal(guestRedirect('reset-password',confirmed,null),null);
assert.equal(guestRedirect('sign-in',confirmed,'/sign-up'),'/account');
for(const path of ['/account','/account/orders/123','/admin','/admin/tickets'])assert.equal(protectedPage(path),true);
for(const path of ['/accounting','/admin-guide','/api/checkout','/sign-in','/reset-password','/auth/callback','/'])assert.equal(protectedPage(path),false);
console.log('Auth routing policy checks passed.');

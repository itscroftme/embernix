import assert from 'node:assert/strict';
import {managementActions,managementLimit,permittedAction} from '../lib/admin-management-policy.ts';
assert.equal(managementLimit,100);
for(const [kind,actions] of Object.entries(managementActions)){
  for(const action of actions) assert.equal(permittedAction(kind,action),true);
  assert.equal(permittedAction(kind,'refund'),false);
}
for(const kind of ['orders','customers','payment_events','profiles','constructor','__proto__']) assert.equal(permittedAction(kind,'delete'),false);
assert.equal(permittedAction('licenses','delete'),false);
assert.equal(permittedAction('tickets','close'),true);
assert.equal(permittedAction('coupons','delete'),true);
console.log('Admin management action policy checks passed.');
assert.equal(permittedAction('ticket_history','hide'),true);
assert.equal(permittedAction('ticket_history','delete'),false);
assert.equal(permittedAction('ticket_history','close'),false);

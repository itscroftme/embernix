// One-time, sandbox-only repair for the exact HTTP 400 captured in Vercel logs.
// No automatic cleanup of ambiguous payments. No Paddle write operations.
import {createClient} from '@supabase/supabase-js';
import {discoverPaddleOrder,discoveryQuery} from '../lib/payments/paddle-discovery.ts';
const id='cc5e3c9d-33ba-4448-8f73-329e10abe386';
const apply=process.argv.includes('--apply');
if(process.argv.slice(2).some(x=>x!=='--apply'))throw Error('Only --apply is supported');
const {NEXT_PUBLIC_SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:serviceKey,PADDLE_SANDBOX_API_KEY:paddleKey}=process.env;
if(!url||!serviceKey||!paddleKey)throw Error('Required local sandbox configuration is missing');
const s=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
const {data:cfg,error:cfgError}=await s.from('payment_environment_config').select('environment').eq('singleton',true).single();
if(cfgError||cfg?.environment!=='sandbox')throw Error('Refusing: not a verified sandbox database');
const {data:o,error}=await s.from('orders').select('id,status,provider,provider_environment,provider_reference,checkout_reference,payment_provider_status,payment_review,payment_check_token,payment_check_until,created_at,coupon_code,subtotal_cents,discount_cents,total_cents').eq('id',id).single();
if(error||!o)throw Error('Order not found');
if(o.provider!=='paddle'||o.provider_environment!=='sandbox'||o.checkout_reference!==null||o.provider_reference!==null||o.payment_review!==null||o.coupon_code!=='E3A6C263'||o.subtotal_cents!==1999||o.discount_cents!==400||o.total_cents!==1599||Date.parse(o.created_at)!==Date.parse('2026-12-29T12:01:30.971547Z'))throw Error('Order does not match the reviewed incident');
if(o.status==='failed'&&o.payment_provider_status==='creation_failed'){console.log('Reviewed order already repaired.');process.exit(0);}
if(o.status!=='pending'||o.payment_provider_status!=='creation_unconfirmed'||Date.now()-Date.parse(o.created_at)<120_000)throw Error('Order is not eligible for this repair');
async function scan(){
 return discoverPaddleOrder(id,o.created_at,async after=>{
  const r=await fetch('https://sandbox-api.paddle.com/transactions?'+discoveryQuery(after),{headers:{Authorization:'Bearer '+paddleKey,'Paddle-Version':'1'},signal:AbortSignal.timeout(12_000)});
  if(!r.ok)throw Error('Paddle listing failed (HTTP '+r.status+'); no changes');
  return r.json();
 },100);
}
if(await scan())throw Error('A matching Paddle transaction exists. Use order reconciliation instead. No changes.');
console.log('Reviewed sandbox order: '+id+' — HTTP 400; no matching Paddle transaction found.');
if(!apply){console.log('Preview only. No records changed. Run again with --apply to mark this exact rejected checkout failed.');process.exit(0);}
const {data:claimed,error:claimError}=await s.rpc('claim_payment_check',{p_order:id,p_environment:'sandbox',p_scheduled:false});
if(claimError||!claimed?.payment_check_token)throw Error('Order is busy or recently checked. No changes.');
const token=claimed.payment_check_token;
try{
 if(claimed.status!=='pending'||claimed.checkout_reference!==null||claimed.provider_reference!==null||claimed.payment_review!==null||claimed.payment_provider_status!=='creation_unconfirmed')throw Error('Order changed. No changes.');
 // Re-check after claiming the order. Require a complete scan before the guarded write.
 if(await scan())throw Error('A matching Paddle transaction exists. No changes.');
 const {data:updated,error:writeError}=await s.from('orders').update({status:'failed',payment_provider_status:'creation_failed',payment_check_error:'Sandbox checkout creation rejected (reviewed HTTP 400)',payment_next_check_at:null})
  .eq('id',id).eq('provider','paddle').eq('provider_environment','sandbox').eq('status','pending').eq('payment_provider_status','creation_unconfirmed')
  .eq('payment_check_token',token).gt('payment_check_until',new Date().toISOString()).is('payment_review',null).is('checkout_reference',null).is('provider_reference',null).select('id').maybeSingle();
 if(writeError||!updated)throw Error('Order was not updated; review current status.');
 console.log('Exact rejected sandbox order marked failed. No orders deleted or charged.');
}finally{
 const {error:releaseError}=await s.from('orders').update({payment_check_token:null,payment_check_until:null}).eq('id',id).eq('payment_check_token',token);
 if(releaseError)console.warn('Could not release verification lease; it expires automatically.');
}

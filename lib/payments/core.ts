import 'server-only';
import {createClient} from '@supabase/supabase-js';
import {configured} from '@/lib/supabase';
import {verifyPaddleAmounts} from './paddle-amounts';
import {ProviderRequestError,paddleTransactionBody,matchingPaddleReference} from './provider-failure';
import {parsePaymentSettings,type Mode,type Provider,type PaymentSettings} from './runtime-policy';
export type {Mode,Provider,PaymentSettings} from './runtime-policy';
export type Snapshot={id:string;items:{product_id:string|null;addon_id?:string|null;title:string;price_cents:number;provider_price_id:string}[];subtotal_cents:number;discount_cents:number;percent_off:number;coupon_code:string|null};
export function siteUrl(m?:Mode){const value=new URL(process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000');if(value.protocol!=='https:'&&!(value.protocol==='http:'&&['localhost','127.0.0.1'].includes(value.hostname)))throw Error('Invalid site URL');if(m==='live'&&value.protocol!=='https:')throw Error('Live payments require HTTPS');return value.origin}
export function service(){if(!configured()||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Payment database unavailable');return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store'})}})}
export function envFor(provider:Provider,environment:Mode,key:string){return process.env[provider.toUpperCase()+'_'+environment.toUpperCase()+'_'+key]||''}
export async function paymentSettings():Promise<PaymentSettings|null>{
 try{const {data,error}=await service().from('payment_environment_config').select('environment,active_provider,checkout_enabled,revision').eq('singleton',true).maybeSingle();return error?null:parsePaymentSettings(data)}catch{return null}
}
export async function mode():Promise<Mode|null>{return (await paymentSettings())?.environment??null}
export function credentialsReady(p:Provider,m:Mode){try{siteUrl(m)}catch{return false}return Boolean(envFor(p,m,'API_KEY').trim()&&envFor(p,m,'WEBHOOK_SECRET').trim()&&(p==='paddle'?envFor(p,m,'CLIENT_TOKEN').trim():envFor(p,m,'ACCOUNT_ID').trim()))}
export function available(cfg:PaymentSettings|null):cfg is PaymentSettings{return !!cfg&&cfg.checkout_enabled&&credentialsReady(cfg.active_provider,cfg.environment)}
export async function assertPaymentEnvironment(m:Mode){
 if(await mode()!==m)throw Error('Payment environment does not match this database');
}
export async function providerRequest(p:Provider,m:Mode,path:string,body?:unknown,idem?:string,method?:'PATCH',envelope=false){
 const root=p==='paddle'?(m==='sandbox'?'https://sandbox-api.paddle.com':'https://api.paddle.com'):(m==='sandbox'?'https://sandbox-api.whop.com/api/v1':'https://api.whop.com/api/v1');
 const key=envFor(p,m,'API_KEY');if(!key)throw Error('Provider API unavailable');
 const verb=method??(body===undefined?'GET':'POST');
 const res=await fetch(root+path,{method:verb,headers:{Authorization:'Bearer '+key,'Content-Type':'application/json',...(p==='whop'?{'Api-Version-Date':'2026-12-18',...(idem?{'Idempotency-Key':idem}:{})}:{'Paddle-Version':'1'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!res.ok){
  const failure=new ProviderRequestError(p,verb,path.split('?')[0],res.status,await res.json().catch(()=>null));
  console.error('[Payments] Provider request rejected',{provider:p,method:verb,resource:path.split('/')[1]?.split('?')[0],status:res.status,code:failure.code,requestId:failure.requestId,fields:failure.fields});
  throw failure;
 }
 const result=await res.json();return p==='paddle'&&!envelope?result.data:result;
}
export function cents(value:unknown){if(typeof value!=='string'&&typeof value!=='number')throw Error('Invalid monetary amount');if(!/^\d+$/.test(String(value)))throw Error('Invalid monetary amount');const n=Number(value);if(!Number.isSafeInteger(n)||n<0||n>2147483647)throw Error('Invalid monetary amount');return n}
export function dollars(value:unknown){if(typeof value!=='number'&&typeof value!=='string')throw Error('Invalid monetary amount');const s=String(value);if(!/^\d+(\.\d{1,2})?$/.test(s))throw Error('Invalid monetary amount');const [whole,fraction='']=s.split('.');return cents(Number(whole)*100+Number(fraction.padEnd(2,'0')))}
export function whopMoney(value:any,nullable=false){if(value==null&&nullable)return 0;if(value?.currency!=='usd')throw Error('Wrong payment currency');return dollars(value.amount)}
export const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function safeWhopCheckout(value:unknown){
 if(typeof value!=='string')throw Error('Unexpected checkout link');
 const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port||!(url.hostname==='whop.com'||url.hostname.endsWith('.whop.com')))throw Error('Unexpected checkout link');return url;
}
export async function openCheckout(p:Provider,m:Mode,o:Snapshot,onCreate:()=>void=()=>{},onReference:(reference:string)=>Promise<void>=async()=>{}){
 const returnUrl=siteUrl(m)+'/checkout/result?order='+o.id+'&intent=verify';
 if(p==='paddle'){
  for(const i of o.items){if(!/^pri_[a-z0-9]+$/.test(i.provider_price_id))throw Error('Invalid price mapping');const price=await providerRequest(p,m,'/prices/'+i.provider_price_id);if(price.id!==i.provider_price_id||price.status!=='active'||price.billing_cycle!==null||price.tax_mode!=='external'||price.unit_price?.currency_code!=='USD'||cents(price.unit_price.amount)!==i.price_cents)throw Error('Product price mismatch')}
  onCreate();
  const t=await providerRequest(p,m,'/transactions',paddleTransactionBody(o));
  const reference=matchingPaddleReference(t,o.id);if(!reference)throw Error('Unexpected transaction identity');
  // Save a provider-confirmed identity before checking the amount. A verification failure must
  // not lose the reference or permit a second transaction.
  await onReference(reference);
  if(!['draft','ready'].includes(t.status))throw Error('Unexpected checkout state');
  const amount=verifyPaddleAmounts(t,o);if(amount.balance!==amount.total)throw Error('Unexpected checkout balance');
  return {reference:t.id,url:siteUrl(m)+'/checkout/paddle?order='+o.id};
 }
 const i=o.items[0],account=envFor(p,m,'ACCOUNT_ID');if(!/^plan_[a-zA-Z0-9]+$/.test(i.provider_price_id))throw Error('Invalid price mapping');
 const variant=await providerRequest(p,m,'/variants/'+i.provider_price_id);
 if(variant.id!==i.provider_price_id||variant.billing_type!=='one_time'||variant.currency!=='usd'||dollars(variant.initial_price)!==i.price_cents||variant.tax_type==='inclusive')throw Error('Product price mismatch');
 if(o.coupon_code){const {data,error}=await service().from('coupons').select('whop_promo_id').eq('code',o.coupon_code).single();if(error||!data?.whop_promo_id||!/^promo_[a-zA-Z0-9]+$/.test(data.whop_promo_id))throw Error('Coupon not configured for checkout');const promo=await providerRequest(p,m,'/promo_codes/'+data.whop_promo_id);if(promo.account?.id!==account||promo.product!=null||!promo.unlimited_stock||promo.one_per_customer||promo.new_users_only||promo.existing_memberships_only||promo.churned_users_only||promo.status!=='active'||promo.code?.toUpperCase()!==o.coupon_code||promo.promo_type!=='percentage'||Math.round(promo.amount_off*100)!==o.percent_off)throw Error('Coupon mapping mismatch')}
 onCreate();
 const c=await providerRequest(p,m,'/checkout_configurations',{account_id:account,variant_id:i.provider_price_id,metadata:{order_id:o.id},redirect_url:returnUrl},o.id);
 const url=safeWhopCheckout(c.purchase_url);if(!/^ch_[a-zA-Z0-9]+$/.test(c.id))throw Error('Unexpected checkout link');
 if(o.coupon_code)url.searchParams.set('promoCode',o.coupon_code);
 return {reference:c.id,url:url.href};
}

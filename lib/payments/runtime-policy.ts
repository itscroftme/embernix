export type Provider='paddle'|'whop';
export type Mode='sandbox'|'live';
export type PaymentSettings={environment:Mode;active_provider:Provider;checkout_enabled:boolean;revision:number};
export const isMode=(v:unknown):v is Mode=>v==='sandbox'||v==='live';
export const isProvider=(v:unknown):v is Provider=>v==='paddle'||v==='whop';
export function parsePaymentSettings(v:unknown):PaymentSettings|null{
 if(!v||typeof v!=='object')return null;
 const r=v as Record<string,unknown>;
 if(!isMode(r.environment)||!isProvider(r.active_provider)||typeof r.checkout_enabled!=='boolean'||
 typeof r.revision!=='number'||!Number.isInteger(r.revision)||r.revision<0||r.revision>2147483647)return null;
 return {environment:r.environment,active_provider:r.active_provider,checkout_enabled:r.checkout_enabled,revision:r.revision};
}

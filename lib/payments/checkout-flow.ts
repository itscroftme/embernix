// Pure orchestration; the database reservation and provider verification remain authoritative.
export type Reservation<T>={kind:'new';id:string;snapshot:T}|{kind:'reuse'|'conflict';id:string};
export type ExistingCheckout={status:string;provider:string;payment_review?:string|null;subtotal_cents:number|null;discount_cents:number|null};
export type PriceQuote={subtotal_cents:number;discount_cents:number};
export const samePrice=(order:ExistingCheckout,quote:PriceQuote)=>order.subtotal_cents===quote.subtotal_cents&&order.discount_cents===quote.discount_cents;
export const canReplace=(order:ExistingCheckout)=>order.status==='pending'&&order.provider==='paddle'&&!order.payment_review;
export const closedUnpaid=(status:string)=>status==='cancelled'||status==='expired';
export type CheckoutDecision<T>={kind:'new';snapshot:T}|{kind:'resume';url:string}|{kind:'review';id:string;changed:boolean};
export async function resolveCheckout<T>(ops:{
 reserve:()=>Promise<Reservation<T>>;
 read:(id:string)=>Promise<ExistingCheckout|null>;
 reconcile:(id:string,cancel:boolean)=>Promise<unknown>;
 resume:(id:string)=>Promise<string|null>;
 matches:(order:ExistingCheckout)=>boolean;
},limit=4):Promise<CheckoutDecision<T>>{
 for(let attempt=0;attempt<limit;attempt++){
  const r=await ops.reserve();
  if(r.kind==='new')return {kind:'new',snapshot:r.snapshot};
  const previous=await ops.read(r.id);
  if(!previous)return {kind:'review',id:r.id,changed:r.kind==='conflict'};
  if(closedUnpaid(previous.status))continue;
  const changed=r.kind==='conflict'||!ops.matches(previous);
  try{
   await ops.reconcile(r.id,changed&&canReplace(previous));
   const current=await ops.read(r.id);
   if(!current)return {kind:'review',id:r.id,changed};
   // Never replace on timeouts, failed checks, missing transactions, declines, or unknown states.
   if(closedUnpaid(current.status))continue;
   if(!changed&&current.status==='pending'){
    const url=await ops.resume(r.id);
    if(url)return {kind:'resume',url};
   }
  }catch{/* ambiguity must not create a second transaction */}
  return {kind:'review',id:r.id,changed};
 }
 throw Error('Previous checkout is still being resolved. Please retry shortly.');
}

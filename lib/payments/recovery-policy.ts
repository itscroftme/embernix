// Pure policy: age alone never makes an order unpaid or terminal.
export const EXPIRY_MS=48*60*60*1000;
export function cancellablePaddle(t:any){
 return (t.status==='draft'||t.status==='ready')&&t.collection_mode==='automatic'&&t.subscription_id===null
  &&Array.isArray(t.payments)&&t.payments.length===0
  &&/^\d+$/.test(String(t.details?.totals?.total))
  &&String(t.details?.totals?.balance)===String(t.details?.totals?.total)
  &&String(t.details?.totals?.credit)==='0';
}
export function nextCheckMs(age:number,failed=false){
 return failed?5*60_000:age<10*60_000?30_000:age<24*60*60_000?5*60_000:60*60_000;
}
export function recoveryEvent(provider:string,reference:string){return 'reconcile:'+provider+':'+reference}

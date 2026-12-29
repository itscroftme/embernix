// Provider API amounts are minor units. Validate the entire immutable order before opening checkout.
type Expected={id:string;subtotal_cents:number;discount_cents:number;items:{provider_price_id:string}[]};
function minor(value:unknown):number{
 if(typeof value!=='string'&&typeof value!=='number')throw Error('Invalid provider amount');
 if(!/^\d+$/.test(String(value)))throw Error('Invalid provider amount');
 const n=Number(value);if(!Number.isSafeInteger(n)||n<0||n>2147483647)throw Error('Invalid provider amount');return n;
}
export function verifyPaddleAmounts(t:any,o:Expected){
 const a=t?.details?.totals;
 if(!/^txn_[a-z0-9]+$/.test(t?.id??'')||t.custom_data?.embernix_order_id!==o.id||t.collection_mode!=='automatic'||t.subscription_id!==null||t.currency_code!=='USD'||!a)
  throw Error('Paddle transaction does not match order');
 const expected=o.items.map(i=>i.provider_price_id).sort();
 if(!Array.isArray(t.items)||t.items.some((i:any)=>i.quantity!==1||typeof i.price?.id!=='string')||JSON.stringify(t.items.map((i:any)=>i.price.id).sort())!==JSON.stringify(expected))
  throw Error('Paddle transaction items do not match order');
 const tax=minor(a.tax),total=minor(a.total);
 if(minor(a.subtotal)!==o.subtotal_cents||minor(a.discount)!==o.discount_cents||total!==o.subtotal_cents-o.discount_cents+tax||minor(a.credit)!==0||minor(a.grand_total)!==total)
  throw Error('Paddle transaction amount does not match order');
 return {tax,total,balance:minor(a.balance)};
}

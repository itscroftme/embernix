// Paddle.js sends monetary amounts in major currency units, unlike the server API.
// This parser is for display only; the server remains authoritative for payment.
export type CheckoutTotals={currency:string;subtotal:number;discount:number;tax:number;total:number;credit:number;balance:number;itemSubtotals:Record<string,number>};
type UnknownRecord=Record<string,unknown>;
const record=(x:unknown):UnknownRecord|null=>typeof x==='object'&&x!==null&&!Array.isArray(x)?x as UnknownRecord:null;
const amount=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0;

export function checkoutTotals(event:unknown,transaction:string):CheckoutTotals|null{
 const e=record(event),data=record(e?.data),totals=record(data?.totals);
 if(!data||data.transaction_id!==transaction||!totals||typeof data.currency_code!=='string'||!(/^[A-Z]{3}$/).test(data.currency_code))return null;
 const {subtotal,discount,tax,total,credit=0,balance=total}=totals;
 if(!amount(subtotal)||!amount(discount)||!amount(tax)||!amount(total)||!amount(credit)||!amount(balance))return null;
 const itemSubtotals:Record<string,number>={};
 if(Array.isArray(data.items))for(const value of data.items){
  const item=record(value),priceId=item?.price_id,lineSubtotal=record(item?.totals)?.subtotal;
  if(typeof priceId==='string'&&/^pri_[a-z0-9]+$/.test(priceId)&&amount(lineSubtotal))itemSubtotals[priceId]=lineSubtotal;
 }
 return {currency:data.currency_code,subtotal,discount,tax,total,credit,balance,itemSubtotals};
}

// Browser display guard only; authoritative fulfillment still uses provider API and database.
export function checkoutMatchesOrder(t:CheckoutTotals,currency:string,subtotalCents:number,discountCents:number){
 const cents=(n:number)=>Math.round(n*100);
 return t.currency===currency&&cents(t.subtotal)===subtotalCents&&cents(t.discount)===discountCents
  &&cents(t.total)===subtotalCents-discountCents+cents(t.tax)&&cents(t.credit)===0;
}

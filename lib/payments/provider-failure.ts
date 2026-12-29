// Only stable provider metadata is retained; never log raw response bodies or credentials.
const token=(value:unknown)=>typeof value==='string'&&/^[a-zA-Z0-9_.[\]-]{1,100}$/.test(value)?value:null;
export class ProviderRequestError extends Error{
 readonly code:string|null;
 readonly requestId:string|null;
 readonly fields:string[];
 readonly requestError:boolean;
 readonly provider:string;readonly method:string;readonly endpoint:string;readonly status:number;
 constructor(provider:string,method:string,endpoint:string,status:number,body:any){
  super('Payment provider request failed');this.name='ProviderRequestError';
  this.provider=provider;this.method=method;this.endpoint=endpoint;this.status=status;
  this.code=token(body?.error?.code);this.requestId=token(body?.meta?.request_id);
  this.requestError=body?.error?.type==='request_error'&&!!this.code;
  this.fields=Array.isArray(body?.error?.errors)?body.error.errors.slice(0,12).flatMap((x:any)=>{const field=token(x?.field);return field?[field]:[]}):[];
 }
}
export function creationRejectedByPaddle(error:unknown){
 return error instanceof ProviderRequestError&&error.provider==='paddle'&&error.method==='POST'&&error.endpoint==='/transactions'&&error.status===400&&error.requestError;
}
export function creationOutcome(attempted:boolean,error:unknown,referenceReceived=false){
 return !referenceReceived&&(!attempted||creationRejectedByPaddle(error))?'creation_failed':'creation_unconfirmed';
}
type PaddleDraft={id:string;items:{provider_price_id:string}[];discount_cents:number;coupon_code:string|null};
export function paddleTransactionBody(o:PaddleDraft){
 return {items:o.items.map(i=>({price_id:i.provider_price_id,quantity:1})),currency_code:'USD',collection_mode:'automatic',custom_data:{embernix_order_id:o.id},
  ...(o.discount_cents?{discount:{type:'flat',amount:String(o.discount_cents),description:'Embernix coupon '+o.coupon_code,recur:false}}:{})};
}
export function matchingPaddleReference(t:any,id:string):string|null{
 return /^txn_[a-z0-9]{26}$/.test(t?.id??'')&&t.custom_data?.embernix_order_id===id&&t.collection_mode==='automatic'&&t.subscription_id===null?t.id:null;
}

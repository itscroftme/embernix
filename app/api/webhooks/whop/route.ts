import {unwrapWebhook} from '@whop/sdk/helpers';
import {envFor,assertPaymentEnvironment,type Mode} from '@/lib/payments/core';
import {whopEvent} from '@/lib/payments/webhooks';
export const runtime='nodejs';
export async function POST(req:Request){
 const raw=await req.text();let event:unknown,m:Mode|undefined;
 for(const environment of ['sandbox','live'] as Mode[]){const key=envFor('whop',environment,'WEBHOOK_SECRET');if(!key)continue;try{event=unwrapWebhook(raw,{headers:Object.fromEntries(req.headers),key});if(m)return new Response('Ambiguous signature',{status:401});m=environment}catch{}}
 if(!m)return new Response('Invalid signature',{status:401});
 try{await assertPaymentEnvironment(m);await whopEvent(event,m,req.headers.get('webhook-id')||'');return new Response('OK')}catch(e){console.error('Whop webhook failed',e instanceof Error?e.message:'unknown');return new Response('Retry required',{status:500})}
}

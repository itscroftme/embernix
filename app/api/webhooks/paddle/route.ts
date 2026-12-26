import {verifyPaddle} from '@/lib/payments/signatures';
import {envFor,assertPaymentEnvironment,type Mode} from '@/lib/payments/core';
import {paddleEvent} from '@/lib/payments/webhooks';
export const runtime='nodejs';
export async function POST(req:Request){
 const raw=await req.text(),header=req.headers.get('paddle-signature');
 const sandboxSecret=envFor('paddle','sandbox','WEBHOOK_SECRET'),liveSecret=envFor('paddle','live','WEBHOOK_SECRET');
 const sandboxVerified=verifyPaddle(raw,header,sandboxSecret),liveVerified=verifyPaddle(raw,header,liveSecret);
 const m:Mode|undefined=sandboxVerified&&!liveVerified?'sandbox':liveVerified&&!sandboxVerified?'live':undefined;
 if(!m){
  if(header){
   const parts=header.split(';').map(p=>p.trim().split('='));
   const ts=parts.find(p=>p[0]==='ts')?.[1];
   const age=ts&&/^\d+$/.test(ts)&&Number.isFinite(Number(ts))?Math.round(Date.now()/1000-Number(ts)):null;
   console.warn('[Paddle] Webhook rejected',{signatureHeaderPresent:true,validSignatureFormat:parts.some(([k,v])=>k==='h1'&&/^[0-9a-f]{64}$/i.test(v||'')),timestampPresent:!!ts,timestampAgeSeconds:age,timestampAccepted:age!==null&&Math.abs(age)<=300,sandboxSecretConfigured:!!sandboxSecret,sandboxSecretHasWhitespace:sandboxSecret!==sandboxSecret.trim(),liveSecretConfigured:!!liveSecret,liveSecretHasWhitespace:liveSecret!==liveSecret.trim(),sandboxVerified,liveVerified,requestBodyBytes:Buffer.byteLength(raw,'utf8')});
  }
  return new Response('Invalid signature',{status:401});
 }
 try{
  await assertPaymentEnvironment(m);
  console.info('[Paddle] Webhook authenticated',{environment:m});
  await paddleEvent(JSON.parse(raw),m);return new Response('OK');
 }catch(e){console.error('[Paddle] Webhook processing failed',e instanceof Error?e.message:'unknown');return new Response('Retry required',{status:500})}
}

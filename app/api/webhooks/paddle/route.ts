import {verifyPaddle} from '@/lib/payments/signatures';
import {envFor,type Mode} from '@/lib/payments/core';
import {paddleEvent} from '@/lib/payments/webhooks';
export const runtime='nodejs';
export async function POST(req:Request){
 const raw=await req.text();const m=(['sandbox','live'] as Mode[]).find(m=>verifyPaddle(raw,req.headers.get('paddle-signature'),envFor('paddle',m,'WEBHOOK_SECRET')));
 if(!m)return new Response('Invalid signature',{status:401});
 try{await paddleEvent(JSON.parse(raw),m);return new Response('OK')}catch(e){console.error('Paddle webhook failed',e instanceof Error?e.message:'unknown');return new Response('Retry required',{status:500})}
}

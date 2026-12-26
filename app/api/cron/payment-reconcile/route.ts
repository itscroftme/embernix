import {timingSafeEqual} from 'node:crypto';
import {scheduledPayments} from '@/lib/payments/reconcile';
export const runtime='nodejs';
export const maxDuration=90;
export const dynamic='force-dynamic';
function authorized(req:Request){
 const secret=process.env.CRON_SECRET;
 if(!secret||secret.length<32)return false;
 const actual=Buffer.from(req.headers.get('authorization')||'');
 const expected=Buffer.from('Bearer '+secret);
 return actual.length===expected.length&&timingSafeEqual(actual,expected);
}
export async function GET(req:Request){
 if(!authorized(req))return new Response('Unauthorized',{status:401});
 try{return Response.json(await scheduledPayments(),{headers:{'Cache-Control':'no-store'}})}
 catch{console.error('[Payments] Scheduled reconciliation unavailable');return new Response('Recovery unavailable',{status:503})}
}

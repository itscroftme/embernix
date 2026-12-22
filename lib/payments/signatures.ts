import {createHmac,timingSafeEqual} from 'node:crypto';
export function verifyPaddle(raw:string,header:string|null,secret:string,now=Date.now()){
 if(!header||!secret)return false;
 const parts=header.split(';').map(s=>s.trim().split('=')),ts=parts.find(p=>p[0]==='ts')?.[1];
 if(!ts||!/^\d+$/.test(ts)||Math.abs(now/1000-Number(ts))>300)return false;
 const expected=createHmac('sha256',secret).update(ts+':'+raw).digest();
 return parts.filter(p=>p[0]==='h1').some(([,h])=>/^[0-9a-f]{64}$/i.test(h||'')&&timingSafeEqual(Buffer.from(h,'hex'),expected));
}

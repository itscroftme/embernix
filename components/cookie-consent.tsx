'use client';
import { UIButton } from './ui/button';

import {useEffect,useState,useRef} from 'react';
import {Cookie} from 'lucide-react';
import Link from 'next/link';
import {readConsent,saveConsent,OPEN_CONSENT_EVENT,CONSENT_KEY,OPTIONAL_KEYS} from '@/lib/cookie-consent';
export function CookieConsent(){
 const [open,setOpen]=useState(false);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  const current=readConsent();if(!current?.functional&&!current?.analytics){try{OPTIONAL_KEYS.forEach(k=>localStorage.removeItem(k))}catch{}}setOpen(!current);
  const show=()=>{setOpen(true);requestAnimationFrame(()=>heading.current?.focus());};
  const sync=(e:StorageEvent)=>{if(e.key===CONSENT_KEY||e.key===null)setOpen(!readConsent());};
  window.addEventListener(OPEN_CONSENT_EVENT,show);window.addEventListener('storage',sync);
  return ()=>{window.removeEventListener(OPEN_CONSENT_EVENT,show);window.removeEventListener('storage',sync);};
 },[]);
 function finish(allow:boolean){try{saveConsent(allow);}catch{/* Storage may be disabled; dismiss for this visit. */}setOpen(false);}
 if(!open)return null;
 return <section className="cookie-panel" aria-labelledby="cookie-heading"><h2 id="cookie-heading" ref={heading} tabIndex={-1}><Cookie size={19}/> Cookies</h2><p>We use essential cookies and optional storage for browsing preferences, recently viewed products and store analytics. Learn more in our <Link href="/privacy">Privacy policy</Link>.</p><div className="cookie-actions"><UIButton type="button" className="cookie-reject" onClick={()=>finish(false)}>Reject optional</UIButton><UIButton type="button" className="cookie-confirm" onClick={()=>finish(true)}>Accept all</UIButton></div></section>;
}

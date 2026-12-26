'use client';
import {useEffect,useRef,useState} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
export function NavigationFeedback(){
 const pathname=usePathname(), search=useSearchParams().toString();
 const [pending,setPending]=useState(false); const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined); const previous=useRef<string|null>(null);
 useEffect(()=>{const key=pathname+'?'+search;clearTimeout(timer.current);setPending(false);if(previous.current!==null&&previous.current!==key){const content=document.querySelector('.account-content')??document.querySelector('.admin-content')??document.querySelector('.main-content')??document.querySelector('.auth-card');if(content&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const targets=content.matches('.admin-content')?Array.from(content.children).filter(x=>!x.matches('.admin-top')):[content];targets.forEach(x=>x.animate([{opacity:.88},{opacity:1}],{duration:150,easing:'ease-out'}));}}previous.current=key;},[pathname,search]);
 useEffect(()=>{function click(e:MouseEvent){if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;const a=e.target instanceof Element?e.target.closest('a[href]'):null;if(!(a instanceof HTMLAnchorElement)||a.download||a.hasAttribute('download')||(a.target&&a.target!=='_self'))return;const u=new URL(a.href,location.href);if(u.origin!==location.origin||!/^https?:$/.test(u.protocol)||u.pathname.startsWith('/api/')||(u.pathname===location.pathname&&u.search===location.search))return;setPending(true);clearTimeout(timer.current);timer.current=setTimeout(()=>setPending(false),15000);}
 function reset(){clearTimeout(timer.current);setPending(false)}
 function start(){setPending(true);clearTimeout(timer.current);timer.current=setTimeout(()=>setPending(false),15000)}
 window.addEventListener('embernix:navigate',start);document.addEventListener('click',click,true);window.addEventListener('pageshow',reset);window.addEventListener('popstate',reset);return()=>{window.removeEventListener('embernix:navigate',start);document.removeEventListener('click',click,true);window.removeEventListener('pageshow',reset);window.removeEventListener('popstate',reset);clearTimeout(timer.current)}},[]);
 return pending?<div className="en-navigation-progress" role="progressbar" aria-label="Navigating"><span/></div>:null;
}

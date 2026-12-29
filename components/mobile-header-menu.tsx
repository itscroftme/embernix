'use client';
import Link from 'next/link';
import {ArrowUpRight,Bell,ChevronDown,LifeBuoy} from 'lucide-react';
import {useEffect,useRef,useState} from 'react';
import type {Category} from '@/lib/types';
import {OPEN_CONSENT_EVENT} from '@/lib/cookie-consent';

export function DiscordIcon(){return <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="none" aria-hidden="true"><path d="M19.7 5.1a18 18 0 0 0-4.4-1.4l-.6 1.2a16 16 0 0 0-5.4 0l-.6-1.2a18 18 0 0 0-4.4 1.4C1.5 9.3.7 13.4 1.1 17.4a18 18 0 0 0 5.4 2.7l1.2-2a11 11 0 0 1-1.8-.9l.4-.3a13 13 0 0 0 11.4 0l.4.3a11 11 0 0 1-1.8.9l1.2 2a18 18 0 0 0 5.4-2.7c.5-4.6-.8-8.6-3.2-12.3ZM8.4 15.1c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Zm7.2 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Z"/></svg>}

type Section='products'|'resources'|'legal';
type Item={href:string;label:string};
const resources:Item[]=[{href:'/blog',label:'Blog'},{href:'/kb',label:'Knowledge Base'}];
const legal:Item[]=[{href:'/terms',label:'Terms of service'},{href:'/privacy',label:'Privacy policy'},{href:'/refunds',label:'Refund policy'}];
const discordUrl='https://discord.com/invite/pxFuksFQdX';

export function MobileHeaderMenu({categories,pathname,userId,unread,onClose}:{
 categories:Category[];pathname:string;userId?:string;unread:number;onClose:()=>void;
}){
 const [section,setSection]=useState<Section|null>(null);
 const panel=useRef<HTMLElement>(null);
 const products:Item[]=[{href:'/products',label:'All products'},...categories.slice().sort((a,b)=>a.position-b.position).map(category=>({href:'/products/'+encodeURIComponent(category.slug),label:category.name}))];
 const active=(href:string)=>href==='/'||href==='/products'?pathname===href:pathname===href||pathname.startsWith(href+'/');
 const groups:{id:Section;label:string;items:Item[];active:boolean}[]=[
  {id:'products',label:'Products',items:products,active:pathname==='/products'||pathname.startsWith('/products/')},
  {id:'resources',label:'Resources',items:resources,active:resources.some(item=>active(item.href))},
  {id:'legal',label:'Legal',items:legal,active:legal.some(item=>active(item.href))},
 ];
 // The sticky header may still be below a multiline announcement. Measure the
 // available viewport instead of assuming its position, including landscape.
 useEffect(()=>{
  const element=panel.current;
  const header=element?.closest('header');
  if(!element||!header)return;
  const update=()=>{
   const viewport=window.visualViewport;
   const bottom=viewport?viewport.height+viewport.offsetTop:window.innerHeight;
   element.style.maxHeight=Math.max(0,Math.floor(bottom-header.getBoundingClientRect().bottom))+'px';
  };
  update();
  window.addEventListener('resize',update);
  window.addEventListener('scroll',update,{passive:true});
  window.visualViewport?.addEventListener('resize',update);
  window.visualViewport?.addEventListener('scroll',update);
  const observer=new ResizeObserver(update);
  observer.observe(header);
  if(header.previousElementSibling)observer.observe(header.previousElementSibling);
  return()=>{
   window.removeEventListener('resize',update);
   window.removeEventListener('scroll',update);
   window.visualViewport?.removeEventListener('resize',update);
   window.visualViewport?.removeEventListener('scroll',update);
   observer.disconnect();
  };
 },[]);
 return <nav ref={panel} id="mobile-header-menu" className="mobile-header-menu" aria-label="Mobile navigation">
  <div className="mobile-header-menu-inner">
   <Link className="mobile-nav-row" href="/" aria-current={pathname==='/'?'page':undefined} onClick={onClose}>Home</Link>
   {groups.map(group=><div key={group.id} className="mobile-nav-group">
    <button type="button" className={'mobile-nav-row'+(group.active?' mobile-nav-active':'')} aria-expanded={section===group.id} aria-controls={'mobile-nav-'+group.id} onClick={()=>setSection(old=>old===group.id?null:group.id)}>
     {group.label}<ChevronDown size={17} aria-hidden="true"/>
    </button>
    <div id={'mobile-nav-'+group.id} className="mobile-nav-submenu" hidden={section!==group.id}>
     {group.items.map(item=><Link key={item.href} href={item.href} aria-current={pathname===item.href?'page':undefined} onClick={onClose}>{item.label}</Link>)}
     {group.id==='legal'&&<button type="button" onClick={()=>{onClose();window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}}>Cookie preferences</button>}
    </div>
   </div>)}
   <div className="mobile-nav-utilities">
    {userId&&<Link href="/account/notifications" className="mobile-nav-row" aria-current={pathname==='/account/notifications'?'page':undefined} onClick={onClose}><Bell size={20} aria-hidden="true"/><span>Notifications</span>{unread>0&&<span className="mobile-notice-count" aria-label={unread+' unread notifications'}>{unread>99?'99+':unread}</span>}</Link>}
    <a href={discordUrl} className="mobile-nav-row" target="_blank" rel="noopener noreferrer" onClick={onClose}><DiscordIcon/><span>Discord community</span><ArrowUpRight size={16} className="mobile-nav-external" aria-hidden="true"/></a>
    <Link href="/support" className="mobile-nav-support" aria-current={pathname==='/support'?'page':undefined} onClick={onClose}><LifeBuoy size={19} aria-hidden="true"/>Support</Link>
   </div>
  </div>
 </nav>;
}

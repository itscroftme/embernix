'use client';
import {useEffect,useRef,useState,useTransition} from 'react';
import {usePathname} from 'next/navigation';
import {AnnouncementBanner} from './announcement-banner';
import {announcementKey,selectAnnouncements,type AnnouncementSurface,type VisibleAnnouncement} from '@/lib/announcements';
import {dismissAnnouncement} from '@/lib/announcement-actions';
import {toast} from './site-toast';

export function AnnouncementArea({initial,surface,enabled=true,initialTime}:{
  initial:VisibleAnnouncement[];surface:AnnouncementSurface;enabled?:boolean;initialTime:number;
}){
  const [rows,setRows]=useState(initial),[now,setNow]=useState(initialTime);
  const [hidden,setHidden]=useState<Set<string>>(()=>new Set());
  const [pending,startTransition]=useTransition();
  const path=usePathname();
  const mounted=useRef(false);
  useEffect(()=>{setRows(initial);setNow(Date.now())},[initial]);
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    let controller:AbortController|undefined;
    async function update(){
      if(document.hidden || !active)return;
      setNow(Date.now());
      controller?.abort();
      controller=new AbortController();
      const signal=controller.signal;
      try{
        const r=await fetch('/api/announcements?placement='+surface,{cache:'no-store',credentials:'same-origin',signal});
        if(!r.ok)throw new Error('Unable to load announcements.');
        const body=await r.json();
        if(active&&!signal.aborted&&Array.isArray(body.announcements))setRows(body.announcements);
      }catch{
        // Avoid keeping a stale customer-targeted message after session/network changes.
        if(active&&!signal.aborted)setRows([]);
      }
    }
    if(mounted.current)void update();
    mounted.current=true;
    const timer=window.setInterval(update,60000);
    window.addEventListener('focus',update);
    document.addEventListener('visibilitychange',update);
    return()=>{active=false;controller?.abort();window.clearInterval(timer);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update)};
  },[surface,path,enabled]);
  // Hide expired messages promptly, even before the next scheduled poll.
  useEffect(()=>{
    const next=rows.map(a=>a.ends_at?Date.parse(a.ends_at):Infinity).filter(t=>t>now&&Number.isFinite(t)).sort((a,b)=>a-b)[0];
    if(next===undefined)return;
    const timer=window.setTimeout(()=>setNow(Date.now()),Math.min(2147483647,Math.max(1,next-Date.now()+20)));
    return()=>window.clearTimeout(timer);
  },[rows,now]);
  const visible=selectAnnouncements(rows,surface,hidden,now);
  if(!enabled || !visible.length)return null;
  return <div className={surface==='website'?'en-announcement-top':'en-announcement-stack'} aria-label={surface==='website'?'Website announcement':'Client announcements'}>
    {visible.map(a=><AnnouncementBanner key={announcementKey(a,surface)} announcement={a} surface={surface} busy={pending}
      onDismiss={()=>startTransition(async()=>{
        try{
          const r=await dismissAnnouncement(a.id,a.revision,surface);
          if(r.error){toast.error(r.error);return;}
          setHidden(old=>new Set([...old,announcementKey(a,surface)]));
        }catch{toast.error('Unable to dismiss announcement. Please try again.');}
      })}/>)}
  </div>;
}

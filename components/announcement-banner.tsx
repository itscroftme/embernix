'use client';
import { UIButton } from './ui/button';

import {AlertCircle,AlertTriangle,ArrowUpRight,CheckCircle2,Info,Megaphone,X} from 'lucide-react';
import {safeAnnouncementUrl,type AnnouncementSurface,type VisibleAnnouncement} from '@/lib/announcements';

const icons={brand:Megaphone,neutral:Megaphone,success:CheckCircle2,info:Info,warning:AlertTriangle,critical:AlertCircle};

export function AnnouncementBanner({announcement:a,surface,onDismiss,busy=false,preview=false}:{
  announcement:VisibleAnnouncement;surface:AnnouncementSurface;onDismiss?:()=>void;busy?:boolean;preview?:boolean;
}){
  const Icon=icons[a.appearance]??Megaphone;
  const href=safeAnnouncementUrl(a.action_url);
  const isStrip=surface==='website';
  // The title is still the accessible label. Only repeat it in the card if
  // it adds information that the authored message does not already contain.
  const normalize=(value:string)=>value.toLowerCase().replace(/\s+/g,' ').trim();
  const title=normalize(a.title);
  const showCardTitle=!isStrip&&!!title&&!normalize(a.message).includes(title);
  const formatMessage=(message:string)=>message.split(/(\bFIRST10\b)/g).map((part,j)=>part==='FIRST10'?<strong key={j} className="en-announcement-code">{part}</strong>:part);
  return <section className={`en-announcement en-announcement-${isStrip?'strip':'card'} en-announcement-${a.appearance}`} aria-label={preview?'Announcement preview':a.title}>
    <div className="en-announcement-inner">
      {!isStrip&&a.show_icon&&<Icon className="en-announcement-icon" size={17} aria-hidden="true"/>}
      <div className="en-announcement-copy">
        {isStrip&&a.show_icon&&<Icon className="en-announcement-inline-icon" size={16} aria-hidden="true"/>}
        {isStrip?a.message.split(/\r?\n/).filter(line=>line.trim()).map((line,i)=><span key={i} className="en-announcement-message">{formatMessage(line)}</span>):<div className="en-announcement-text">{showCardTitle&&<strong className="en-announcement-title">{a.title}</strong>}{showCardTitle&&' '}<span className="en-announcement-message">{formatMessage(a.message)}</span></div>}
        {isStrip&&href&&a.action_text&&<span className="en-announcement-divider" aria-hidden="true"/>}
        {href&&a.action_text&&(preview
          ?<span className="en-announcement-link">{a.action_text}<ArrowUpRight size={14} aria-hidden="true"/></span>
          :<a className="en-announcement-link" href={href}>{a.action_text}<ArrowUpRight size={14} aria-hidden="true"/></a>)}
      </div>
      {a.dismissible && (preview
        ?<span className="en-announcement-close" aria-hidden="true"><X size={17}/></span>
        :<UIButton type="button" className="en-announcement-close" onClick={onDismiss} disabled={busy} aria-label={`Dismiss ${a.title}`}><X size={17} aria-hidden="true"/></UIButton>)}
    </div>
  </section>;
}

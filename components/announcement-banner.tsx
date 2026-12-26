'use client';
import {AlertCircle,AlertTriangle,ArrowRight,CheckCircle2,Info,Megaphone,X} from 'lucide-react';
import {safeAnnouncementUrl,type AnnouncementSurface,type VisibleAnnouncement} from '@/lib/announcements';

const icons={brand:Megaphone,neutral:Megaphone,success:CheckCircle2,info:Info,warning:AlertTriangle,critical:AlertCircle};

export function AnnouncementBanner({announcement:a,surface,onDismiss,busy=false,preview=false}:{
  announcement:VisibleAnnouncement;surface:AnnouncementSurface;onDismiss?:()=>void;busy?:boolean;preview?:boolean;
}){
  const Icon=icons[a.appearance]??Megaphone;
  const href=safeAnnouncementUrl(a.action_url);
  const isStrip=surface==='website';
  return <section className={`en-announcement en-announcement-${isStrip?'strip':'card'} en-announcement-${a.appearance}`} aria-label={preview?'Announcement preview':a.title}>
    <div className="en-announcement-inner">
      {a.show_icon&&<Icon className="en-announcement-icon" size={isStrip?16:22} aria-hidden="true"/>}
      <div className="en-announcement-copy">
        {!isStrip&&<strong className="en-announcement-title">{a.title}</strong>}
        <span className="en-announcement-message">{a.message}</span>
        {href&&a.action_text&&(preview
          ?<span className="en-announcement-link">{a.action_text}<ArrowRight size={15}/></span>
          :<a className="en-announcement-link" href={href}>{a.action_text}<ArrowRight size={15} aria-hidden="true"/></a>)}
      </div>
      {a.dismissible && (preview
        ?<span className="en-announcement-close" aria-hidden="true"><X size={17}/></span>
        :<button type="button" className="en-announcement-close" onClick={onDismiss} disabled={busy} aria-label={`Dismiss ${a.title}`}><X size={17} aria-hidden="true"/></button>)}
    </div>
  </section>;
}

import {z} from 'zod';

export const placements = ['website','dashboard','both'] as const;
export const appearances = ['brand','neutral','success','info','warning','critical'] as const;
export const audiences = ['everyone','guests','registered','customers','owners'] as const;
export const statuses = ['draft','published','archived'] as const;
export type AnnouncementPlacement = typeof placements[number];
export type AnnouncementSurface = Exclude<AnnouncementPlacement,'both'>;
export type AnnouncementAppearance = typeof appearances[number];
export type AnnouncementAudience = typeof audiences[number];
export type AnnouncementStatus = typeof statuses[number];

export type VisibleAnnouncement = {
  id: string; revision: string; title: string; message: string;
  appearance: AnnouncementAppearance; action_text: string|null; action_url: string|null;
  show_icon: boolean; dismissible: boolean; priority: number; ends_at: string|null;
};
export type Announcement = VisibleAnnouncement & {
  placement: AnnouncementPlacement; audience: AnnouncementAudience; target_product_id: string|null;
  status: AnnouncementStatus; starts_at: string|null; created_at: string; updated_at: string;
};

export function safeAnnouncementUrl(value: string|null|undefined): string|null {
  const s=value?.trim();
  if(!s || s.length>2048 || /[\s\\\u0000-\u001f\u007f]/.test(s)) return null;
  if(s.startsWith('/') && !s.startsWith('//')) return s;
  if(!s.startsWith('https://')) return null;
  try {
    const u=new URL(s);
    return u.protocol==='https:' && !!u.hostname && !u.username && !u.password ? u.href : null;
  } catch { return null; }
}

// Website strips have no authored title. Keep a short internal label for the
// existing non-null database title column and the administrator's list.
export function stripAnnouncementTitle(message:string):string {
  const text=message.trim().replace(/\s+/g,' ');
  if(!text)return 'Website announcement';
  if(text.length<=120)return text;
  return text.slice(0,119).replace(/[\uD800-\uDBFF]$/,'').trimEnd()+'…';
}

export function announcementLabel(a:Pick<Announcement,'placement'|'title'|'message'>):string {
  return a.placement==='website'?stripAnnouncementTitle(a.message):a.title;
}

const date = z.iso.datetime({offset:true}).nullable();
export const announcementInput = z.object({
  title:z.string().trim().min(1,'Enter a title.').max(120),
  message:z.string().trim().min(1,'Enter an announcement message.').max(1000),
  placement:z.enum(placements), appearance:z.enum(appearances), audience:z.enum(audiences),
  target_product_id:z.uuid().nullable(), action_text:z.string().trim().min(1).max(60).nullable(),
  action_url:z.string().trim().max(2048).nullable(), show_icon:z.boolean(), dismissible:z.boolean(),
  priority:z.number().int().min(0).max(100), status:z.enum(statuses),
  starts_at:date, ends_at:date,
}).superRefine((v,ctx)=>{
  const issue=(message:string,path:string)=>ctx.addIssue({code:'custom',message,path:[path]});
  if((v.audience==='owners')!==Boolean(v.target_product_id))issue('Select a target product for product owners.','target_product_id');
  if(v.audience==='guests' && v.placement!=='website')issue('Guests cannot access the client dashboard.','audience');
  if(v.placement!=='dashboard' && v.message.length>240)issue('Website strip messages must be 240 characters or fewer.','message');
  if(Boolean(v.action_text)!==Boolean(v.action_url))issue('Enter both action text and a destination URL, or leave both blank.','action_url');
  if(v.action_url && !safeAnnouncementUrl(v.action_url))issue('Use an internal path or an HTTPS URL without credentials.','action_url');
  if(v.starts_at && v.ends_at && Date.parse(v.ends_at)<=Date.parse(v.starts_at))issue('End time must be after start time.','ends_at');
});
export type AnnouncementInput = z.infer<typeof announcementInput>;

export function displayStatus(a: Pick<Announcement,'status'|'starts_at'|'ends_at'>, now=Date.now()) {
  if(a.status!=='published')return a.status;
  if(a.ends_at && Date.parse(a.ends_at)<=now)return 'expired';
  if(a.starts_at && Date.parse(a.starts_at)>now)return 'scheduled';
  return 'active';
}

export const dismissalCookie='embernix-announcement-dismissals';
export function announcementKey(a: Pick<VisibleAnnouncement,'id'|'revision'>, surface:AnnouncementSurface) {
  return `${a.id}:${a.revision}:${surface==='website'?'w':'d'}`;
}
export function readDismissalKeys(raw?:string) {
  // Keep the cookie bounded below typical 4KB per-cookie limits.
  return (raw??'').split('|').filter(k=>/^[0-9a-f-]{36}:[0-9a-f-]{36}:[wd]$/.test(k)).slice(-30);
}
export function selectAnnouncements(rows:VisibleAnnouncement[], surface:AnnouncementSurface, dismissed:ReadonlySet<string>, now=Date.now()) {
  return rows.filter(a=>(!a.ends_at || Date.parse(a.ends_at)>now) &&
    (!a.dismissible || !dismissed.has(announcementKey(a,surface))))
    .slice(0,surface==='website'?1:3);
}

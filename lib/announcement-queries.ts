import 'server-only';
import {cookies} from 'next/headers';
import {configured,currentUser,db} from './supabase';
import {announcementKey,dismissalCookie,readDismissalKeys,type AnnouncementSurface,type VisibleAnnouncement} from './announcements';

export async function listVisibleAnnouncements(surface:AnnouncementSurface):Promise<VisibleAnnouncement[]> {
  if(!configured())return [];
  const user=await currentUser();
  if(surface==='dashboard' && !user)return [];
  const s=await db();
  const {data,error}=await s.rpc('visible_announcements',{p_placement:surface});
  // Fail closed without breaking the shop if the migration has not been installed yet.
  if(error) {
    console.warn('[Announcements] Unable to load:',error.code);
    return [];
  }
  const rows=(data??[]) as VisibleAnnouncement[];
  if(user)return rows;
  const jar=await cookies();
  const dismissed=new Set(readDismissalKeys(jar.get(dismissalCookie)?.value));
  return rows.filter(a=>!a.dismissible || !dismissed.has(announcementKey(a,surface)));
}

import {AnnouncementArea} from './announcement-area';
import {listVisibleAnnouncements} from '@/lib/announcement-queries';
import {configured,currentUser} from '@/lib/supabase';
import type {AnnouncementSurface} from '@/lib/announcements';

export async function AnnouncementSlot({surface}:{surface:AnnouncementSurface}){
  if(!configured())return null;
  const [initial,user]=await Promise.all([listVisibleAnnouncements(surface),currentUser()]);
  return <AnnouncementArea key={surface+':'+(user?.id??'guest')} initial={initial} surface={surface} initialTime={Date.now()}/>;
}

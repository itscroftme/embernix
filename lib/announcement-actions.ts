'use server';
import {z} from 'zod';
import {cookies} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {requireAdmin} from './actions';
import {configured,currentUser,db} from './supabase';
import {announcementInput,announcementKey,dismissalCookie,readDismissalKeys,safeAnnouncementUrl} from './announcements';
import {listVisibleAnnouncements} from './announcement-queries';

type Result={message:string;error?:never}|{error:string;message?:never};
const uuid=z.uuid();
function refreshAnnouncements(){revalidatePath('/','layout');}

export async function saveAnnouncement(input:unknown, id?:string, revision?:string):Promise<Result>{
  const admin=await requireAdmin();
  if(!admin)return {error:'Administrator access required.'};
  const parsed=announcementInput.safeParse(input);
  if(!parsed.success)return {error:parsed.error.issues[0]?.message??'Invalid announcement.'};
  if((id || revision) && (!uuid.safeParse(id).success || !uuid.safeParse(revision).success))
    return {error:'Invalid announcement reference.'};
  const row={...parsed.data,action_url:safeAnnouncementUrl(parsed.data.action_url)};
  const query=id
    ?admin.s.from('announcements').update(row).eq('id',id).eq('revision',revision!)
    :admin.s.from('announcements').insert(row);
  const {data,error}=await query.select('id').maybeSingle();
  if(error)return {error:'Unable to save announcement. Check its settings and database migration.'};
  if(!data)return {error:'This announcement changed in another session. Refresh before saving again.'};
  refreshAnnouncements();
  return {message:'Announcement saved.'};
}
export async function archiveAnnouncement(id:string,revision:string):Promise<Result>{
  const admin=await requireAdmin();
  if(!admin)return {error:'Administrator access required.'};
  if(!uuid.safeParse(id).success || !uuid.safeParse(revision).success)return {error:'Invalid announcement reference.'};
  const {data,error}=await admin.s.from('announcements').update({status:'archived'}).eq('id',id).eq('revision',revision).select('id').maybeSingle();
  if(error || !data)return {error:'Unable to archive. Refresh and try again.'};
  refreshAnnouncements();
  return {message:'Announcement archived.'};
}

export async function dismissAnnouncement(id:string,revision:string,placement:'website'|'dashboard'):Promise<Result>{
  if(!configured() || !uuid.safeParse(id).success || !uuid.safeParse(revision).success ||
    (placement!=='website' && placement!=='dashboard'))return {error:'Invalid announcement.'};
  const user=await currentUser();
  if(user){
    const s=await db();
    const {data,error}=await s.rpc('dismiss_announcement',{p_id:id,p_revision:revision,p_placement:placement});
    if(error || data!==true)return {error:'This announcement can no longer be dismissed.'};
  }else{
    if(placement!=='website')return {error:'Sign in first.'};
    const rows=await listVisibleAnnouncements(placement);
    const jar=await cookies();
    const key=announcementKey({id,revision},placement);
    const keys=readDismissalKeys(jar.get(dismissalCookie)?.value);
    if(!keys.includes(key) && !rows.some(a=>a.id===id&&a.revision===revision&&a.dismissible))
      return {error:'This announcement can no longer be dismissed.'};
    jar.set(dismissalCookie,[...keys.filter(k=>k!==key),key].slice(-30).join('|'),{
      httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:60*60*24*365,
    });
  }
  return {message:'Announcement dismissed.'};
}

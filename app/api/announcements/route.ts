import {listVisibleAnnouncements} from '@/lib/announcement-queries';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','Vary':'Cookie'};
export async function GET(request:Request){
  const surface=new URL(request.url).searchParams.get('placement');
  if(surface!=='website' && surface!=='dashboard')return Response.json({error:'Invalid placement.'},{status:400,headers});
  try {
    return Response.json({announcements:await listVisibleAnnouncements(surface)},{headers});
  }catch {
    return Response.json({announcements:[]},{status:503,headers});
  }
}

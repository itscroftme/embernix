import {requireAdmin} from '@/lib/actions';
import {AdminAnnouncements} from '@/components/admin-announcements';
import type {Announcement} from '@/lib/announcements';
import './announcements-admin.css';

export const dynamic='force-dynamic';
export default async function Page(){
  const admin=await requireAdmin();
  if(!admin)return null;
  const [rows,products]=await Promise.all([
    admin.s.from('announcements').select('*').order('created_at',{ascending:false}).limit(500),
    admin.s.from('products').select('id,title').order('title').limit(1000),
  ]);
  if(rows.error || products.error)return <section className="panel"><h1>Announcements</h1><p>Unable to load announcements. Verify that migration 033_announcements.sql has been installed.</p></section>;
  return <AdminAnnouncements rows={(rows.data??[]) as Announcement[]} products={products.data??[]} initialTime={Date.now()}/>;
}

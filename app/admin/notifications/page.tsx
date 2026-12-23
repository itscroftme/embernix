import {requireAdmin} from '@/lib/actions';
import {AdminNotifications} from '@/components/admin-notifications';
import '@/components/admin-commerce.css';
import '../support-admin.css';
export default async function Page(){const a=await requireAdmin();if(!a)return null;const [rows,users,products]=await Promise.all([a.s.from('notifications').select('id,user_id,title,message,type,link,created_at').order('created_at',{ascending:false}).limit(500),a.s.from('profiles').select('id,username').order('username').limit(1000),a.s.from('products').select('id,title').order('title').limit(1000)]);if(rows.error||users.error||products.error)throw new Error('Unable to load notifications.');return <AdminNotifications rows={rows.data??[]} users={users.data??[]} products={products.data??[]}/>}

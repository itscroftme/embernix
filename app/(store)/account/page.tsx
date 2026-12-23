import {currentUser,db,configured} from '@/lib/supabase';
import Link from 'next/link';
import {Package,Receipt,Bell,PackageOpen,MessagesSquare} from 'lucide-react';
import {money} from '@/lib/types';
import './overview.css';
export const metadata={title:'Account overview'};
const date=(value:string)=>new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
export default async function Account(){
 if(!configured())return null;const user=await currentUser();if(!user)return null;const s=await db();
 const [profile,purchases,orders,notices,tickets,recent,recentOrders,recentTickets]=await Promise.all([
 s.from('profiles').select('username').eq('id',user.id).maybeSingle(),
 s.from('purchases').select('id',{count:'exact',head:true}).eq('active',true).eq('user_id',user.id),
 s.from('orders').select('id',{count:'exact',head:true}).eq('user_id',user.id),
 s.from('notifications').select('id',{count:'exact',head:true}).eq('user_id',user.id).is('read_at',null),
 s.from('support_tickets').select('id',{count:'exact',head:true}).eq('user_id',user.id).in('status',['open','replied']),
 s.from('purchases').select('id,product_id,product:products(title),created_at').eq('user_id',user.id).eq('active',true).order('created_at',{ascending:false}).limit(3),
 s.from('orders').select('id,status,total_cents,created_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(3),
 s.from('support_tickets').select('id,subject,status,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(3)]);
 const ids=(recent.data??[]).map(p=>p.product_id);
 const releases=ids.length?await s.from('product_releases').select('product_id,version,created_at').in('product_id',ids).order('created_at',{ascending:false}):{data:[],error:null};
 return <div className="account-overview-v2">
 <div className="account-welcome"><h1>Welcome back, {profile.data?.username||'Customer'}</h1><p className="muted">Access your products, orders and account.</p></div>
 <div className="overview-stats">{[{Icon:Package,label:'Purchases',result:purchases,href:'/account/purchases'},{Icon:MessagesSquare,label:'Tickets',result:tickets,href:'/account/tickets'},{Icon:Receipt,label:'Orders',result:orders,href:'/account/orders'},{Icon:Bell,label:'Notifications',result:notices,href:'/account/notifications'}].map(({Icon,label,result,href})=><Link className="overview-stat" href={href} key={label} aria-label={`${label}: ${result.error?'unavailable':result.count??0}${label==='Tickets'?' open':label==='Notifications'?' unread':''}`}><div className="overview-stat-main"><strong>{result.error?'—':result.count??0}</strong><Icon size={28} strokeWidth={1.8}/></div><span className="overview-stat-strip">{label}</span></Link>)}</div>
 <section className="overview-table-card"><h2>Recent purchases</h2><div className="overview-table-scroll"><table><thead><tr><th>Product</th><th>Version</th><th>Purchased</th><th>Action</th></tr></thead><tbody>{recent.data?.map(p=>{const product=p.product as unknown as {title:string}|null;const release=releases.data?.find(r=>r.product_id===p.product_id);return <tr key={p.id}><td className="overview-name">{product?.title??'Product'}</td><td>{release?.version??'—'}</td><td>{date(p.created_at)}</td><td><Link className="overview-action" href={'/account/purchases/'+p.id}>Manage</Link></td></tr>})}</tbody></table></div>{recent.error?<p className="overview-empty">Unable to load purchases.</p>:!recent.data?.length?<div className="overview-empty"><PackageOpen size={26}/><span>No purchases yet</span></div>:null}</section>
 <div className="overview-pair">
 <section className="overview-table-card"><h2>Recent orders</h2><div className="overview-table-scroll"><table><thead><tr><th>Order</th><th>Total</th><th>Status</th></tr></thead><tbody>{recentOrders.data?.map(o=><tr key={o.id}><td><Link className="overview-name" href={'/account/orders/'+o.id}>{o.id.slice(0,8)}</Link></td><td>{money(o.total_cents)}</td><td><span className={'overview-status overview-status-'+o.status}>{o.status.replaceAll('_',' ')}</span></td></tr>)}</tbody></table></div>{recentOrders.error?<p className="overview-empty">Unable to load orders.</p>:!recentOrders.data?.length?<div className="overview-empty"><Receipt size={26}/><span>No orders yet</span></div>:null}</section>
 <section className="overview-table-card"><h2>Recent support tickets</h2><div className="overview-table-scroll"><table><thead><tr><th>Subject</th><th>Status</th><th>Action</th></tr></thead><tbody>{recentTickets.data?.map(t=><tr key={t.id}><td className="overview-name" title={t.subject}>{t.subject}</td><td><span className={'overview-status overview-status-'+t.status}>{t.status}</span></td><td><Link className="overview-action" href={'/account/tickets/'+t.id}>View</Link></td></tr>)}</tbody></table></div>{recentTickets.error?<p className="overview-empty">Unable to load tickets.</p>:!recentTickets.data?.length?<div className="overview-empty"><MessagesSquare size={26}/><span>No support tickets</span></div>:null}</section>
 </div></div>
}

import {configured,currentUser,db} from '@/lib/supabase';
import Link from 'next/link';
export const metadata={title:'Support'};
export default async function Support(){
 const user=await currentUser();let page:{title:string;body:string}|null=null;
 if(configured()){const s=await db();const {data}=await s.from('pages').select('title,body').eq('slug','support').eq('published',true).maybeSingle();page=data;}
 return <div className="ticket-page support-landing"><h1>{page?.title||'Support'}</h1><section className="panel support-entry"><div><h2>Support tickets</h2><p className="muted">Get help with your products, orders and downloads.</p></div><Link className="button primary" href={user?'/account/tickets':'/sign-in?next=/account/tickets'}>{user?'My tickets':'Sign in to contact support'}</Link></section>{page?.body&&<article className="panel legal support-content"><p className="preserve">{page.body}</p></article>}</div>
}

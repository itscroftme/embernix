import {configured,db} from '@/lib/supabase';
import {notFound} from 'next/navigation';
const names:Record<string,string>={about:'About us',support:'Support',terms:'Terms of service',privacy:'Privacy policy',refunds:'Refund policy'};
export default async function Legal({params}:{params:Promise<{legal:string}>}){const {legal}=await params;if(!names[legal])notFound();let page=null;if(configured()){const s=await db();const {data}=await s.from('pages').select('title,body').eq('slug',legal).eq('published',true).maybeSingle();page=data;}return <article className="panel legal"><h1>{page?.title||names[legal]}</h1>{page?<p className="preserve">{page.body}</p>:<p className="muted">This page is not published yet.</p>}</article>}

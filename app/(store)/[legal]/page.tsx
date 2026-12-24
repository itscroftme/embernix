import {publicMetadata} from '@/lib/seo';
import {publishedPage} from '@/lib/cms-pages';
import {RichRender} from '@/components/rich-render';
import {notFound} from 'next/navigation';
const names:Record<string,string>={about:'About us',terms:'Terms of service',privacy:'Privacy policy',refunds:'Refund policy'};
type Props={params:Promise<{legal:string}>};
export async function generateMetadata({params}:Props){const {legal}=await params;const page=await publishedPage(legal);return page?publicMetadata('/'+legal,page.seo_title||page.title,page.seo_description,null,page.seo_index):{title:'Page not found',robots:{index:false}};}
export default async function Legal({params}:Props){
 const {legal}=await params;
 const page=await publishedPage(legal);
 if(!page)notFound();
 return <article className="cms-page"><h1 className="cms-page-title">{page?.title||names[legal]}</h1>{page?<><p className="cms-updated">Last updated: {new Date(page.updated_at).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})}</p><RichRender content={page.body_json} legacy={page.body}/></>:<p className="muted">This page is not published yet.</p>}</article>;
}

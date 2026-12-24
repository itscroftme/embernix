import {publicMetadata} from '@/lib/seo';
import {KBSidebar} from '../kb-sidebar';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {FileText,ChevronRight} from 'lucide-react';
import {KBIcon} from '../kb-icons';
import {kbCategories,kbArticles} from '@/lib/kb';
type Props={params:Promise<{category:string}>};
export async function generateMetadata({params}:Props){const slug=(await params).category;const cat=(await kbCategories()).find(c=>c.slug===slug);return cat?publicMetadata('/kb/'+cat.slug,cat.name,cat.description):{title:'Category not found',robots:{index:false}};}
export default async function Category({params}:Props){const slug=(await params).category;const cats=await kbCategories();const c=cats.find(c=>c.slug===slug);if(!c)notFound();const articles=await kbArticles([c.id]);return <div className="kb-article-layout"><KBSidebar categories={cats} activeId={c.id}/><section><header className="kb-category-head"><span className="kb-category-icon"><KBIcon name={c.icon} size={28}/></span><div><h1>{c.name}</h1><p>{c.description}</p></div></header><div className="kb-list">{articles.map(a=><Link key={a.id} href={`/kb/${c.slug}/${a.slug}`}><FileText size={21}/><div><strong>{a.title}</strong>{a.excerpt&&<p>{a.excerpt}</p>}</div><ChevronRight size={17}/></Link>)}</div>{!articles.length&&<p className="kb-empty">No articles available yet.</p>}</section></div>}

import {publicMetadata} from '@/lib/seo';
import {KBFeedback} from '@/components/kb-feedback';
import {KBSidebar} from '../../kb-sidebar';
import {notFound} from 'next/navigation';
import {CalendarDays} from 'lucide-react';
import {kbCategories,kbArticles,kbDate} from '@/lib/kb';
import {RichRender} from '@/components/rich-render';
type Props={params:Promise<{category:string;article:string}>};
async function load(params:Props['params']){const p=await params;const categories=await kbCategories();const c=categories.find(c=>c.slug===p.category);if(!c)notFound();const articles=await kbArticles([c.id]);const a=articles.find(a=>a.slug===p.article);if(!a)notFound();return {c,a,categories};}
export async function generateMetadata({params}:Props){const {a,c}=await load(params);return publicMetadata('/kb/'+c.slug+'/'+a.slug,a.seo_title||a.title,a.seo_description||a.excerpt,null,a.seo_index!==false,'article');}
export default async function Article({params}:Props){const {c,a,categories}=await load(params);return <div className="kb-article-layout"><KBSidebar categories={categories} activeId={c.id}/><article className="kb-article"><h1>{a.title}</h1>{a.excerpt&&<p className="kb-excerpt">{a.excerpt}</p>}<p className="kb-updated"><CalendarDays size={16}/>Updated {kbDate(a.updated_at)}</p><RichRender content={a.body_json} legacy={a.body}/><KBFeedback articleId={a.id}/></article></div>;}

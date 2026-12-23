import {BlogCoverImage} from '@/components/blog-cover-image';
import {CalendarDays,Clock} from 'lucide-react';
import Link from 'next/link';
import {BlogShare} from './blog-share';
import './article.css';
import {notFound} from 'next/navigation';
import {blogPosts,readingTime,blogDate} from '@/lib/blog';
import {RichRender} from '@/components/rich-render';
import '../blog.css';
type Props={params:Promise<{slug:string}>};
export async function generateMetadata({params}:Props){const [p]=await blogPosts((await params).slug);return p?{title:p.seo_title||p.title,description:p.seo_description||p.excerpt,robots:{index:p.seo_index,follow:p.seo_index},openGraph:{title:p.seo_title||p.title,description:p.seo_description||p.excerpt,images:p.seo_image_url?[p.seo_image_url]:p.cover_url&&!/\.svg(?:[?#]|$)/i.test(p.cover_url)?[p.cover_url]:[]}}:{title:'Post not found',robots:{index:false}};}
export default async function Post({params}:Props){const [p]=await blogPosts((await params).slug);if(!p)notFound();
const tags=(post:typeof p)=>new Set((post.blog_post_tags??[]).map((t:any)=>t.blog_tags?.id).filter(Boolean));
const currentTags=tags(p);
const score=(post:typeof p)=>[...tags(post)].filter(id=>currentTags.has(id)).length;
const related=(await blogPosts()).filter(post=>post.id!==p.id).sort((a,b)=>score(b)-score(a)).slice(0,3);
return <article className="blog-article blog-editorial"><header className="blog-intro"><h1>{p.title}</h1><p className="muted">{p.excerpt}</p><div className="blog-meta"><span className="blog-author"><svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="#A78BFA"/><rect x="9" y="10" width="5" height="12" rx="2.5" fill="#211B30"/><rect x="18" y="10" width="5" height="12" rx="2.5" fill="#211B30"/></svg>{p.author||'Embernix'}</span><span><CalendarDays size={15}/>{blogDate(p.published_at)}</span><span><Clock size={15}/>{readingTime(p.body??'')} min read</span></div></header><div className="blog-editorial-grid"><div className="blog-editorial-main"><BlogCoverImage className="blog-cover" src={p.cover_url} title={p.title} excerpt={p.excerpt??''} article/><RichRender content={p.body_json} legacy={p.body}/></div><aside className="blog-editorial-side"><BlogShare title={p.title} slug={p.slug}/>{related.length>0&&<section className="blog-side-card"><h2>Related posts</h2>{related.map(post=><Link className="blog-related-row" key={post.id} href={'/blog/'+post.slug}><BlogCoverImage src={post.thumbnail_url||post.cover_url} title={post.title} excerpt={post.excerpt??''}/><span><strong>{post.title}</strong><small>{blogDate(post.published_at)}</small></span></Link>)}</section>}</aside></div></article>}

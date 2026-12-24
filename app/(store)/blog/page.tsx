import {publicMetadata} from '@/lib/seo';
import {blogPosts,readingTime,blogDate} from '@/lib/blog';
import {BlogListing} from './blog-listing';
import './blog.css';
export const metadata=publicMetadata('/blog','Blog','Product updates, announcements and insights from Embernix.');
export default async function Blog(){const posts=await blogPosts();return <BlogListing posts={posts.map(p=>({id:p.id,slug:p.slug,title:p.title,excerpt:p.excerpt??'',cover:p.thumbnail_url||p.cover_url,body:p.body??'',date:blogDate(p.published_at),minutes:readingTime(p.body??''),tags:(p.blog_post_tags??[]).flatMap((t:any)=>t.blog_tags?[{slug:t.blog_tags.slug,name:t.blog_tags.name}]:[])}))}/>}

import 'server-only';
import {configured,db} from './supabase';
export async function blogPosts(slug?:string){if(!configured())return [];const s=await db();let q=s.from('blog_posts').select('*,blog_post_tags(blog_tags(id,name,slug))').eq('published',true).lte('published_at',new Date().toISOString()).order('published_at',{ascending:false});if(slug)q=q.eq('slug',slug);const {data,error}=await q;if(error)throw Error(error.message);return data??[];}
export const readingTime=(body:string)=>Math.max(1,Math.ceil(body.trim().split(/\s+/).filter(Boolean).length/220));
export const blogDate=(date:string)=>new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

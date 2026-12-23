'use server';
import {requireAdmin} from './actions';
import {normalizeRichContent,safeContentUrl} from './rich-content';
import {revalidatePath} from 'next/cache';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function saveBlog(kind:'posts'|'tags',f:FormData):Promise<{error?:string;message?:string}>{
 const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};
 if(kind!=='posts'&&kind!=='tags')return {error:'Invalid content type.'};
 const str=(k:string)=>String(f.get(k)||'').trim();const id=str('id'),slug=str('slug');
 if((id&&!uuid.test(id))||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return {error:'Invalid ID or slug.'};
 const title=str(kind==='posts'?'title':'name');if(!title||title.length>200)return {error:'Enter a name or title of up to 200 characters.'};
 const table=kind==='posts'?'blog_posts':'blog_tags';let values:Record<string,unknown>={slug,[kind==='posts'?'title':'name']:title};
 const tags=[...new Set(f.getAll('tags').map(String))];
 if(kind==='posts'){
  if(tags.some(t=>!uuid.test(t)))return {error:'Invalid tag.'};
  if(tags.length){const r=await a.s.from('blog_tags').select('id').in('id',tags);if(r.error||r.data?.length!==tags.length)return {error:'One or more tags no longer exist.'};}
  let body_json;try{body_json=normalizeRichContent(JSON.parse(str('body_json')))}catch{return {error:'Invalid article content.'};}
  const date=new Date(str('published_at')+'Z');if(!Number.isFinite(date.getTime()))return {error:'Enter a valid publication date.'};
  for(const k of ['cover_url','thumbnail_url','seo_image_url'])if(str(k)&&!safeContentUrl(str(k),true))return {error:'Invalid image URL.'};
  values={...values,body_json,body:str('body'),excerpt:str('excerpt'),author:str('author')||'Embernix',cover_url:str('cover_url')||null,thumbnail_url:str('thumbnail_url')||null,published:f.get('published')==='on',published_at:date.toISOString(),seo_title:str('seo_title')||null,seo_description:str('seo_description')||null,seo_image_url:str('seo_image_url')||null,seo_index:f.get('seo_index')==='on'};
 }
 const r=await (id?a.s.from(table).update(values).eq('id',id):a.s.from(table).insert(values)).select('id').single();if(r.error)return {error:r.error.message};
 if(kind==='posts'){
  const post=r.data.id;const old=await a.s.from('blog_post_tags').select('tag_id').eq('post_id',post);if(old.error)return {error:'Post saved; tag lookup failed: '+old.error.message};
  const remove=(old.data??[]).map(t=>t.tag_id).filter(t=>!tags.includes(t));
  if(tags.length){const add=await a.s.from('blog_post_tags').upsert(tags.map(tag_id=>({post_id:post,tag_id})),{onConflict:'post_id,tag_id',ignoreDuplicates:true});if(add.error)return {error:'Post saved; tag update failed: '+add.error.message};}
  if(remove.length){const del=await a.s.from('blog_post_tags').delete().eq('post_id',post).in('tag_id',remove);if(del.error)return {error:'Post saved; tag removal failed: '+del.error.message};}
 }
 revalidatePath('/blog','layout');revalidatePath('/admin/blog-posts');revalidatePath('/admin/blog-tags');return {message:'Saved successfully.'};
}
export async function deleteBlog(kind:'posts'|'tags',id:string){const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};if(!uuid.test(id)||(kind!=='posts'&&kind!=='tags'))return {error:'Invalid request.'};const {error}=await a.s.from(kind==='posts'?'blog_posts':'blog_tags').delete().eq('id',id);revalidatePath('/blog','layout');revalidatePath('/admin/blog-posts');revalidatePath('/admin/blog-tags');return error?{error:error.message}:{message:'Deleted.'};}

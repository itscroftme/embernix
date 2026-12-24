import type {MetadataRoute} from 'next';
import {catalog} from '@/lib/catalog';
import {blogPosts} from '@/lib/blog';
import {kbCategories,kbArticles} from '@/lib/kb';
import {configured,db} from '@/lib/supabase';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const base='https://www.embernix.org';
 const paths=new Set<string>(['/','/products','/blog','/kb','/support']);
 if(configured()){
 const [{categories,products},posts,kbc,s]=await Promise.all([catalog(),blogPosts(),kbCategories(),db()]);
 for(const c of categories)paths.add('/products/'+c.slug);
 for(const p of products)if(p.category?.slug&&p.seo_index!==false)paths.add('/products/'+p.category.slug+'/'+p.slug);
 for(const p of posts)if(p.seo_index!==false)paths.add('/blog/'+p.slug);
 for(const c of kbc)paths.add('/kb/'+c.slug);
 for(const a of await kbArticles(kbc.map(c=>c.id))){const c=kbc.find(c=>c.id===a.category_id);if(c&&a.seo_index!==false)paths.add('/kb/'+c.slug+'/'+a.slug);}
 const {data,error}=await s.from('pages').select('slug,seo_index').eq('published',true);if(error)throw Error(error.message);
 for(const p of data??[]){if(p.seo_index===false)paths.delete('/'+p.slug);else paths.add('/'+p.slug);}
 }
 return [...paths].map(path=>({url:base+path}));
}

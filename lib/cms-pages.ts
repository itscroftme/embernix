import 'server-only';
import {configured,db} from './supabase';
import type {Metadata} from 'next';
export async function publishedPage(slug:string){
 if(!configured())return null;
 const s=await db();
 const {data,error}=await s.from('pages').select('title,body,body_json,seo_title,seo_description,seo_index,updated_at').eq('slug',slug).eq('published',true).maybeSingle();
 if(error)throw new Error(error.message);
 return data;
}
export function pageMetadata(page:Awaited<ReturnType<typeof publishedPage>>,fallback:string):Metadata{
 return {title:page?.seo_title||page?.title||fallback,description:page?.seo_description||undefined,robots:{index:!!page&&page.seo_index,follow:!!page&&page.seo_index}};
}

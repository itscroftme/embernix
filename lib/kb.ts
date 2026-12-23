import 'server-only';
import {configured,db} from './supabase';
export type KBCategory={id:string;slug:string;name:string;description:string;icon:string;position:number};
export type KBArticle={id:string;category_id:string;slug:string;title:string;excerpt:string;body:string;body_json:unknown;updated_at:string;seo_title:string|null;seo_description:string|null;seo_index:boolean};
export async function kbCategories():Promise<KBCategory[]>{if(!configured())return [];const s=await db();const {data,error}=await s.from('kb_categories').select('id,slug,name,description,icon,position').eq('published',true).order('position').order('name');if(error)throw Error(error.message);return data??[];}
export async function kbArticles(ids:string[],slug?:string):Promise<KBArticle[]>{if(!configured()||!ids.length)return [];const s=await db();let q=s.from('kb_articles').select('id,category_id,slug,title,excerpt,body,body_json,updated_at,seo_title,seo_description,seo_index').eq('published',true).in('category_id',ids).order('position').order('title');if(slug)q=q.eq('slug',slug);const {data,error}=await q;if(error)throw Error(error.message);return data??[];}
export const kbDate=(date:string)=>new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export function kbText(node:unknown):string{if(!node||typeof node!=='object')return '';const n=node as {text?:string;content?:unknown[]};return [typeof n.text==='string'?n.text:'',...(Array.isArray(n.content)?n.content.map(kbText):[])].join(' ');}

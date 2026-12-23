'use server';
import {requireAdmin} from './actions';
import {normalizeRichContent} from './rich-content';
import {revalidatePath} from 'next/cache';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const icons=['book-open','rocket','credit-card','key-round','download','user-round','wrench'];
function refresh(){revalidatePath('/kb','layout');revalidatePath('/admin/kb-articles');revalidatePath('/admin/kb-categories');}
export async function saveKB(kind:'articles'|'categories',f:FormData):Promise<{error?:string;message?:string}>{
 const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};
 if(kind!=='articles'&&kind!=='categories')return {error:'Invalid content type.'};
 const str=(k:string)=>String(f.get(k)||'').trim(),id=str('id'),slug=str('slug'),article=kind==='articles',title=str(article?'title':'name'),position=Number(str('position'));
 if((id&&!uuid.test(id))||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||slug.length>200)return {error:'Invalid ID or slug.'};
 if(!title||title.length>200||!Number.isInteger(position)||position<0||position>2147483647)return {error:'Enter a valid title and position.'};
 let values:Record<string,unknown>={slug,[article?'title':'name']:title,position,published:f.get('published')==='on'};
 if(article){const category_id=str('category_id');if(!uuid.test(category_id))return {error:'Select a category.'};const c=await a.s.from('kb_categories').select('id').eq('id',category_id).maybeSingle();if(c.error||!c.data)return {error:'Category not found.'};let body_json;try{body_json=normalizeRichContent(JSON.parse(str('body_json')))}catch{return {error:'Invalid article content.'};}values={...values,category_id,body_json,body:str('body'),excerpt:str('excerpt'),seo_title:str('seo_title')||null,seo_description:str('seo_description')||null,seo_index:f.get('seo_index')==='on'};}
 else{if(!icons.includes(str('icon')))return {error:'Invalid icon.'};values={...values,description:str('description'),icon:str('icon')};}
 const table=article?'kb_articles':'kb_categories';const r=await (id?a.s.from(table).update(values).eq('id',id):a.s.from(table).insert(values)).select('id').single();if(r.error)return {error:r.error.message};refresh();return {message:'Saved successfully.'};
}
export async function deleteKB(kind:'articles'|'categories',id:string):Promise<{error?:string;message?:string}>{const a=await requireAdmin();if(!a)return {error:'Administrator access required.'};if(!uuid.test(id)||(kind!=='articles'&&kind!=='categories'))return {error:'Invalid request.'};const {error}=await a.s.from(kind==='articles'?'kb_articles':'kb_categories').delete().eq('id',id);if(error)return {error:error.code==='23503'?'Move or delete the articles in this category first.':error.message};refresh();return {message:'Deleted.'};}

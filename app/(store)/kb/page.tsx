import {kbCategories,kbArticles,kbText} from '@/lib/kb';
import {KBListing} from './kb-listing';
export const metadata={title:'Knowledge Base',description:'Find answers, helpful guides and product documentation.'};
export default async function KB({searchParams}:{searchParams:Promise<{q?:string}>}){const raw=(await searchParams).q;const cats=await kbCategories();const articles=await kbArticles(cats.map(c=>c.id));return <KBListing categories={cats} articles={articles.map(a=>({id:a.id,category_id:a.category_id,slug:a.slug,title:a.title,excerpt:a.excerpt,text:`${a.body} ${kbText(a.body_json)}`}))} initial={typeof raw==='string'?raw.trim().slice(0,200):''}/>}

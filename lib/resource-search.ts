import 'server-only';
import {blogPosts} from './blog';
import {kbCategories,kbArticles} from './kb';
export async function resourceSearchItems(){
 const [posts,categories]=await Promise.all([blogPosts().catch(()=>[]),kbCategories().catch(()=>[])]);
 const articles=await kbArticles(categories.map(c=>c.id)).catch(()=>[]);
 return [...posts.map(p=>({id:'blog-'+p.id,title:p.title,summary:p.excerpt,cover:p.thumbnail_url||p.cover_url,price:'Blog',href:'/blog/'+p.slug,category:'Blog'})),...articles.flatMap(a=>{const c=categories.find(c=>c.id===a.category_id);return c?[{id:'kb-'+a.id,title:a.title,summary:a.excerpt,cover:null,price:'Guide',href:`/kb/${c.slug}/${a.slug}`,category:'Knowledge Base '+c.name}]:[];})];
}

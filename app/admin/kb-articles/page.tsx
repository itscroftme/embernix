import {requireAdmin} from '@/lib/actions';
import {KBAdmin} from '@/components/kb-admin';
export default async function Page(){const a=await requireAdmin();if(!a)return null;const [articles,categories]=await Promise.all([a.s.from('kb_articles').select('*').order('position').order('title'),a.s.from('kb_categories').select('*').order('position').order('name')]);if(articles.error||categories.error)throw Error(articles.error?.message||categories.error?.message);return <KBAdmin kind="articles" rows={articles.data??[]} categories={categories.data??[]}/>;}

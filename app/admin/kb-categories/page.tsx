import {requireAdmin} from '@/lib/actions';
import {KBAdmin} from '@/components/kb-admin';
export default async function Page(){const a=await requireAdmin();if(!a)return null;const categories=await a.s.from('kb_categories').select('*').order('position').order('name');if(categories.error)throw Error(categories.error.message);return <KBAdmin kind="categories" rows={categories.data??[]} categories={categories.data??[]}/>;}

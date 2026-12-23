import {requireAdmin} from '@/lib/actions';
import {BlogAdmin} from '@/components/blog-admin';
export default async function Page(){const a=await requireAdmin();if(!a)return null;const tags=await a.s.from('blog_tags').select('*').order('name');if(tags.error)throw Error(tags.error.message);return <BlogAdmin kind="tags" rows={tags.data??[]} tags={tags.data??[]}/>;}

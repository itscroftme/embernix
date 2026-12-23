import {requireAdmin} from '@/lib/actions';
import {BlogAdmin} from '@/components/blog-admin';
export default async function Page(){const a=await requireAdmin();if(!a)return null;const [posts,tags]=await Promise.all([a.s.from('blog_posts').select('*,blog_post_tags(tag_id)').order('created_at',{ascending:false}),a.s.from('blog_tags').select('*').order('name')]);if(posts.error||tags.error)throw Error(posts.error?.message||tags.error?.message);return <BlogAdmin kind="posts" rows={posts.data??[]} tags={tags.data??[]}/>;}

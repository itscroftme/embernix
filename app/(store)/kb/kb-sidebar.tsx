import Link from 'next/link';
import {KBIcon} from './kb-icons';
import type {KBCategory} from '@/lib/kb';
export function KBSidebar({categories,activeId}:{categories:KBCategory[];activeId:string}){return <aside className="kb-sidebar kb-category-sidebar"><Link className="kb-sidebar-title" href="/kb">Knowledge Base</Link>{categories.map(item=><Link key={item.id} aria-current={item.id===activeId?'page':undefined} href={`/kb/${item.slug}`}><KBIcon name={item.icon} size={17}/>{item.name}</Link>)}</aside>;}

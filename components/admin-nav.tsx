'use client';
import { UIButton } from './ui/button';

import {useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {KeyRound,ChartNoAxesColumn,LayoutDashboard,Package,Layers,Receipt,Users,Star,Bell,FileText,PanelLeftClose,PanelLeftOpen,Ticket,MessagesSquare,Newspaper,Tag,BookOpen,Blocks,Megaphone,CreditCard} from 'lucide-react';
import {Brand} from './brand';
import './admin-sidebar-as09.css';
const groups=[
 {label:'General',links:[['/admin','Overview',LayoutDashboard],['/admin/analytics','Analytics',ChartNoAxesColumn]]},
 {label:'Products',links:[['/admin/products','Products',Package],['/admin/categories','Categories',Layers],['/admin/reviews','Reviews',Star]]},
 {label:'Commerce',links:[['/admin/orders','Orders',Receipt],['/admin/coupons','Coupons',Ticket],['/admin/licenses','Licenses',KeyRound],['/admin/payment-settings','Payment settings',CreditCard]]},
 {label:'Management',links:[['/admin/customers','Customers',Users],['/admin/tickets','Support tickets',MessagesSquare],['/admin/notifications','Notifications',Bell]]},
 {label:'Blog',links:[['/admin/blog-posts','Posts',Newspaper],['/admin/blog-tags','Tags',Tag]]},
 {label:'Knowledge Base',links:[['/admin/kb-articles','Articles',BookOpen],['/admin/kb-categories','Categories',Layers]]},
 {label:'Website',links:[['/admin/pages','Pages',FileText],['/admin/announcements','Announcements',Megaphone]]},
 {label:'Configuration',links:[['/admin/integrations','Integrations',Blocks]]}
] as const;
export function AdminNav(){const [collapsed,setCollapsed]=useState(false);const path=usePathname();return <aside className={'admin-sidebar '+(collapsed?'collapsed':'')}><div className="admin-brand">{!collapsed&&<Brand/>}<UIButton className="icon-link admin-toggle" aria-label="Toggle sidebar" aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}>{collapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}</UIButton></div><nav className="side-nav" aria-label="Administration">{groups.map(group=><div className="admin-nav-group" key={group.label}>{!collapsed&&<small>{group.label}</small>}{group.links.map(([href,label,Icon])=>{const active=path===href||(href!='/admin'&&path.startsWith(href+'/'));return <Link title={label} aria-label={label} aria-current={active?'page':undefined} key={href} href={href} className={active?'active':''}><Icon size={20}/>{!collapsed&&<span>{label}</span>}</Link>})}</div>)}</nav></aside>}

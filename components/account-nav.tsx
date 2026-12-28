'use client';
import { UIButton } from './ui/button';

import {UserAvatar} from './user-avatar';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {LayoutDashboard,Package,Receipt,Bell,UserRound,LogOut,Pencil,MessagesSquare} from 'lucide-react';
import {signOut} from '@/lib/actions';
export function AccountNav({username,email}:{username:string;email:string}){
 const pathname=usePathname();
 return <aside className="account-sidebar"><div className="profile-card"><UserAvatar className="avatar" size={44}/><div><div className="profile-name"><strong>{username}</strong><Link aria-label="Edit account" href="/account/settings"><Pencil size={15}/></Link></div><small>{email}</small></div></div><nav className="side-nav" aria-label="Account navigation">{[{href:'/account',label:'Overview',Icon:LayoutDashboard},{href:'/account/purchases',label:'My purchases',Icon:Package},{href:'/account/orders',label:'Orders',Icon:Receipt},{href:'/account/tickets',label:'Support tickets',Icon:MessagesSquare},{href:'/account/notifications',label:'Notifications',Icon:Bell},{href:'/account/settings',label:'Account',Icon:UserRound}].map(({href,label,Icon})=>{const active=pathname===href||(href!='/account'&&pathname.startsWith(href+'/'));return <Link key={href} href={href} prefetch={true} className={active?'active':''} aria-current={active?'page':undefined}><Icon size={18}/>{label}</Link>})}<form action={signOut}><UIButton><LogOut size={18}/> Logout</UIButton></form></nav></aside>
}

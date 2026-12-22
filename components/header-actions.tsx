'use client';
import {UserAvatar} from './user-avatar';
import Link from 'next/link';
import {Bell,ShoppingBasket,Settings,ChevronDown,CheckCheck,Package,ShoppingBag,Megaphone,LayoutGrid,Server,CreditCard,PanelsTopLeft,Puzzle,LayoutDashboard,ShieldCheck,LogOut,MessagesSquare,Globe} from 'lucide-react';
import {Brand} from './brand';
import {useCart} from './cart-context';
import {useEffect,useRef,useState} from 'react';
import type {Notice,Category} from '@/lib/types';
import {useRouter,usePathname} from 'next/navigation';
import {createBrowserClient} from '@supabase/ssr';
import {markNotice,signOut} from '@/lib/actions';
import {toast} from 'sonner';

export function NoticeIcon({type}:{type:string}){const Icon=type==='release'?Package:type==='purchase'?ShoppingBag:type==='ticket'?MessagesSquare:Megaphone;return <span className="notice-icon"><Icon size={19}/></span>}
const categoryIcons:Record<string,typeof LayoutGrid>={pterodactyl:Server,paymenter:CreditCard,tebex:ShoppingBag,websites:PanelsTopLeft,standalone:Globe,addons:Puzzle};
type Menu='products'|'notifications'|'account';
export function HeaderActions({username,email,admin,userId,notices,unread,categories}:{username:string;email:string;admin:boolean;userId?:string;notices:Notice[];unread:number;categories:Category[]}){
 const {ids}=useCart();const [open,setOpen]=useState<Menu|null>(null);const router=useRouter();const pathname=usePathname();
 const root=useRef<HTMLDivElement>(null);const triggers=useRef<Partial<Record<Menu,HTMLButtonElement|null>>>({});
 const close=()=>setOpen(null);const toggle=(m:Menu)=>setOpen(prev=>prev===m?null:m);
 useEffect(()=>{setOpen(null)},[pathname]);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!(e.target instanceof Node)||!root.current?.contains(e.target))setOpen(null)};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(null);triggers.current[open]?.focus()}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key)}},[open]);
 useEffect(()=>{if(!userId)return;const s=createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);const channel=s.channel('notifications-'+userId).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:'user_id=eq.'+userId},()=>router.refresh()).subscribe();return()=>{void s.removeChannel(channel)}},[userId,router]);
 const read=async(id:string)=>{const r=await markNotice(id);if(r.error)toast.error(r.error);router.refresh()};
 const menuItems=[{id:'all',slug:'',name:'All products',description:'Explore our complete collection of digital products.'},...categories];
 return <div className="header-top" ref={root}>
  <Brand/>
  <nav className="top-links" aria-label="Main navigation">
   <a className={'desktop-nav '+(pathname==='/'?'nav-active':'')} aria-current={pathname==='/'?'page':undefined} href="/" onClick={close}>Home</a>
   <button className={'nav-trigger '+(open==='products'?'opened ':'')+(pathname==='/products'||pathname.startsWith('/products/')?'nav-active':'')} ref={el=>{triggers.current.products=el}} aria-expanded={open==='products'} aria-controls="products-menu" onClick={()=>toggle('products')}>Products <ChevronDown size={15}/></button>
   <Link className={'desktop-nav header-support '+(pathname==='/support'||pathname.startsWith('/support/')?'nav-active':'')} aria-current={pathname==='/support'?'page':undefined} href="/support" onClick={close}>Support</Link>
  </nav>
  <div className="header-actions">
   <a className="icon-link discord-link" href="https://discord.com/invite/pxFuksFQdX" target="_blank" rel="noopener noreferrer" aria-label="Join our Discord"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" stroke="none" aria-hidden="true"><path d="M19.7 5.1a18 18 0 0 0-4.4-1.4l-.6 1.2a16 16 0 0 0-5.4 0l-.6-1.2a18 18 0 0 0-4.4 1.4C1.5 9.3.7 13.4 1.1 17.4a18 18 0 0 0 5.4 2.7l1.2-2a11 11 0 0 1-1.8-.9l.4-.3a13 13 0 0 0 11.4 0l.4.3a11 11 0 0 1-1.8.9l1.2 2a18 18 0 0 0 5.4-2.7c.5-4.6-.8-8.6-3.2-12.3ZM8.4 15.1c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Zm7.2 0c-1.1 0-2-1-2-2.2s.9-2.2 2-2.2 2 1 2 2.2-.9 2.2-2 2.2Z"/></svg></a>
   <Link className="icon-link" href="/cart" aria-label={`Cart, ${ids.length} products`} onClick={close}><ShoppingBasket size={22}/>{ids.length>0&&<span className="count">{ids.length}</span>}</Link>
   {userId?<><div className="notification-wrap">
    <button className="icon-link" ref={el=>{triggers.current.notifications=el}} onClick={()=>toggle('notifications')} aria-label="Notifications" aria-expanded={open==='notifications'} aria-controls="notifications-menu"><Bell size={22}/>{unread>0&&<span className="count">{unread>99?'99+':unread}</span>}</button>
    {open==='notifications'&&<div className="notification-dropdown" id="notifications-menu"><div className="panel-heading"><h3>Notifications</h3><button className="text-link" onClick={()=>void read('all')}><CheckCheck size={16}/> Mark all as read</button></div>{notices.length?notices.map(n=><Link key={n.id} className={'notice-row '+(!n.read_at?'unread':'')} href={n.link?.startsWith('/')&&!n.link.startsWith('//')?n.link:'/account/notifications'} onClick={()=>{void read(n.id);close()}}><NoticeIcon type={n.type}/><div><strong>{n.title}</strong><p>{n.message}</p><small>{new Date(n.created_at).toLocaleDateString()}</small></div>{!n.read_at&&<i className="dot"/>}</Link>):<p className="empty-mini">No notifications yet.</p>}<Link className="dropdown-footer" href="/account/notifications" onClick={close}>View all notifications</Link></div>}
   </div><div className="account-wrap">
    <button ref={el=>{triggers.current.account=el}} className="account-link" aria-label="Account menu" aria-expanded={open==='account'} aria-controls="account-menu" onClick={()=>toggle('account')}><UserAvatar className="header-avatar" size={36}/><ChevronDown size={13}/></button>
    {open==='account'&&<div id="account-menu" className="account-dropdown"><div className="dropdown-profile"><UserAvatar className="header-avatar" size={38}/><div><strong>{username}</strong><small>{email}</small></div></div>
     {[{href:'/account',label:'Dashboard',Icon:LayoutDashboard},{href:'/account/purchases',label:'My purchases',Icon:Package},{href:'/account/settings',label:'Account settings',Icon:Settings},...(admin?[{href:'/admin',label:'Admin panel',Icon:ShieldCheck}]:[])].map(({href,label,Icon})=><Link key={href} href={href} onClick={close}><Icon size={18}/>{label}</Link>)}
     <form className="account-menu-logout" action={signOut}><button className="logout-link"><LogOut size={18}/> Logout</button></form>
    </div>}
   </div></>:<Link className="button secondary header-sign-in" href="/sign-in">Sign in</Link>}
  </div>
  {open==='products'&&<div id="products-menu" className="mega-menu"><div className="mega-grid">{menuItems.map(c=>{const Icon=c.id==='all'?LayoutGrid:categoryIcons[c.slug]||Package;return <a className="mega-item" key={c.id} href={c.slug?'/products/'+c.slug:'/products'} onClick={close}><span className="mega-icon"><Icon size={23}/></span><span><strong>{c.name}</strong>{c.description&&<small>{c.description}</small>}</span></a>})}</div><div className="mobile-menu-links"><Link href="/" onClick={close}>Home</Link><Link href="/support" onClick={close}>Support</Link></div></div>}
 </div>
}

'use client';
import { UIButton } from './ui/button';

import {UIDropdown} from './ui/dropdown';
import {UserAvatar} from './user-avatar';
import Link from 'next/link';
import {Bell,ShoppingCart,Settings,ChevronDown,CheckCheck,Package,ShoppingBag,Megaphone,LayoutDashboard,ShieldCheck,LogOut,MessagesSquare,LifeBuoy,Menu as MenuIcon,X} from 'lucide-react';
import {Brand} from './brand';
import {ProductMegaMenu} from './product-mega-menu';
import {useCart} from './cart-context';
import {useEffect,useRef,useState} from 'react';
import type {Notice,Category} from '@/lib/types';
import {useRouter,usePathname} from 'next/navigation';
import {createBrowserClient} from '@supabase/ssr';
import {markNotice,signOut} from '@/lib/actions';
import {toast} from '@/components/site-toast';
import './notification-dropdown.css';
import {MobileHeaderMenu,DiscordIcon} from './mobile-header-menu';

export function NoticeIcon({type}:{type:string}){const Icon=type==='release'?Package:type==='purchase'?ShoppingBag:type==='ticket'?MessagesSquare:Megaphone;return <span className="notice-icon"><Icon size={19}/></span>}
import {OPEN_CONSENT_EVENT} from '@/lib/cookie-consent';
type Menu='resources'|'legal'|'products'|'notifications'|'account'|'mobile';
export function HeaderActions({username,email,admin,userId,notices,unread,categories,adminOnly=false}:{username:string;email:string;admin:boolean;userId?:string;notices:Notice[];unread:number;categories:Category[];adminOnly?:boolean}){
 const {ids}=useCart();const [open,setOpen]=useState<Menu|null>(null);const router=useRouter();const pathname=usePathname();
 const root=useRef<HTMLDivElement>(null);const triggers=useRef<Partial<Record<Menu,HTMLButtonElement|null>>>({});
 const close=()=>setOpen(null);const toggle=(m:Menu)=>setOpen(prev=>prev===m?null:m);
 useEffect(()=>{setOpen(null)},[pathname]);
 useEffect(()=>{
  if(adminOnly)return;
  const query=window.matchMedia('(max-width: 1080px)');
  const changed=()=>setOpen(null);
  query.addEventListener('change',changed);
  return()=>query.removeEventListener('change',changed);
 },[adminOnly]);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!(e.target instanceof Node)||!root.current?.contains(e.target))setOpen(null)};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(null);triggers.current[open]?.focus()}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key)}},[open]);
 useEffect(()=>{if(!userId)return;const s=createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);const channel=s.channel('notifications-'+userId).on('postgres_changes',{event:'*',schema:'public',table:'notifications',filter:'user_id=eq.'+userId},()=>router.refresh()).subscribe();return()=>{void s.removeChannel(channel)}},[userId,router]);
 const read=async(id:string)=>{const r=await markNotice(id);if(r.error)toast.error(r.error);router.refresh()};
 return <div className={'header-top'+(!adminOnly&&open==='products'?' pd14e-open':'')} ref={root}>
  {!adminOnly&&<><Brand onClick={close}/>
  <nav className="top-links" aria-label="Main navigation">
   <a className={'desktop-nav '+(pathname==='/'?'nav-active':'')} aria-current={pathname==='/'?'page':undefined} href="/" onClick={close}>Home</a>
   <UIButton className={'nav-trigger '+(open==='products'?'opened ':'')+(pathname==='/products'||pathname.startsWith('/products/')?'nav-active':'')} ref={el=>{triggers.current.products=el}} aria-expanded={open==='products'} aria-controls="products-menu" onClick={()=>toggle('products')}>Products <ChevronDown size={15}/></UIButton>
   {open==='products'&&<ProductMegaMenu categories={categories} onClose={close}/>}
   <div className="legal-nav-wrap"><UIButton type="button" className={'nav-trigger legal-trigger '+((pathname.startsWith('/blog')||pathname.startsWith('/kb'))?'nav-active':'')} ref={el=>{triggers.current.resources=el}} aria-expanded={open==='resources'} aria-controls="resources-menu" onClick={()=>toggle('resources')}>Resources <ChevronDown size={15}/></UIButton>{open==='resources'&&<UIDropdown className="legal-nav-menu" id="resources-menu"><Link href="/blog" onClick={close}>Blog</Link><Link href="/kb" onClick={close}>Knowledge Base</Link></UIDropdown>}</div>
   <div className="legal-nav-wrap"><UIButton type="button" className={'nav-trigger legal-trigger '+(['/terms','/privacy','/refunds'].includes(pathname)?'nav-active':'')} ref={el=>{triggers.current.legal=el}} aria-expanded={open==='legal'} aria-controls="legal-menu" onClick={()=>toggle('legal')}>Legal <ChevronDown size={15}/></UIButton>
   {open==='legal'&&<UIDropdown className="legal-nav-menu" id="legal-menu">{[{href:'/terms',label:'Terms of service'},{href:'/privacy',label:'Privacy policy'},{href:'/refunds',label:'Refund policy'}].map(item=><Link key={item.href} href={item.href} onClick={close}>{item.label}</Link>)}<UIButton type="button" onClick={()=>{close();window.dispatchEvent(new Event(OPEN_CONSENT_EVENT))}}>Cookie preferences</UIButton></UIDropdown>}</div>
  </nav></>}
  <div className="header-actions">
   <a className="icon-link discord-link" href="https://discord.com/invite/pxFuksFQdX" target="_blank" rel="noopener noreferrer" aria-label="Join our Discord"><DiscordIcon/></a>
   <Link className="icon-link header-cart" href="/cart" aria-label={`Cart, ${ids.length} products`} onClick={close}><ShoppingCart size={22} aria-hidden="true"/>{ids.length>0&&<span className="count">{ids.length}</span>}</Link>
   {userId&&<div className="notification-wrap">
    <UIButton className="icon-link" ref={el=>{triggers.current.notifications=el}} onClick={()=>toggle('notifications')} aria-label="Notifications" aria-expanded={open==='notifications'} aria-controls="notifications-menu"><Bell size={22}/>{unread>0&&<span className="count">{unread>99?'99+':unread}</span>}</UIButton>
    {open==='notifications'&&<div className="notification-dropdown nd04" id="notifications-menu"><div className="nd04-heading"><h3>Notifications</h3><UIButton type="button" className="nd04-read" disabled={!unread} onClick={()=>void read('all')}><CheckCheck size={16}/> Mark all as read</UIButton></div><div className="nd04-list" tabIndex={0} aria-label="Recent notifications">{notices.length?notices.map(n=><Link key={n.id} className="nd04-row" href={n.link?.startsWith('/')&&!n.link.startsWith('//')?n.link:'/account/notifications'} onClick={()=>{void read(n.id);close()}}><NoticeIcon type={n.type}/><div className="nd04-copy"><strong>{n.title}</strong><p>{n.message}</p><small>{new Date(n.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</small></div>{!n.read_at&&<span className="nd04-dot" aria-label="Unread"/>}</Link>):<p className="nd04-empty">No notifications yet.</p>}</div><Link className="nd04-footer" href="/account/notifications" onClick={close}>View all notifications</Link></div>}
   </div>}
   {!adminOnly&&<Link className="header-support" href="/support" aria-label="Support" aria-current={pathname==='/support'?'page':undefined} onClick={close}><LifeBuoy size={19} aria-hidden="true"/><span>Support</span></Link>}
   {userId?<div className="account-wrap">
    <UIButton ref={el=>{triggers.current.account=el}} className="account-link" aria-label="Account menu" aria-expanded={open==='account'} aria-controls="account-menu" onClick={()=>toggle('account')}><UserAvatar className="header-avatar" size={36}/><ChevronDown size={13}/></UIButton>
    {open==='account'&&<UIDropdown id="account-menu" className="account-dropdown"><div className="dropdown-profile"><UserAvatar className="header-avatar" size={38}/><div><strong>{username}</strong><small>{email}</small></div></div>
     {[{href:'/account',label:'Dashboard',Icon:LayoutDashboard},{href:'/account/purchases',label:'My purchases',Icon:Package},{href:'/account/settings',label:'Account settings',Icon:Settings},...(admin?[{href:'/admin',label:'Admin panel',Icon:ShieldCheck}]:[])].map(({href,label,Icon})=><Link key={href} href={href} onClick={close}><Icon size={18}/>{label}</Link>)}
     <form className="account-menu-logout" action={signOut}><UIButton className="logout-link"><LogOut size={18}/> Logout</UIButton></form>
    </UIDropdown>}
   </div>:<Link className="button secondary header-sign-in" href="/sign-in">Sign in</Link>}
   {!adminOnly&&<UIButton type="button" className="mobile-header-toggle" ref={el=>{triggers.current.mobile=el}} aria-label={open==='mobile'?'Close navigation':'Open navigation'} aria-expanded={open==='mobile'} aria-controls="mobile-header-menu" onClick={()=>toggle('mobile')}>{open==='mobile'?<X size={23} aria-hidden="true"/>:<MenuIcon size={23} aria-hidden="true"/>}</UIButton>}
  </div>
  {!adminOnly&&open==='mobile'&&<MobileHeaderMenu categories={categories} pathname={pathname} userId={userId} unread={unread} onClose={close}/>}
 </div>
}

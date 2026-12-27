import './account.css';
import {currentUser,db,configured} from '@/lib/supabase';
import {redirect} from 'next/navigation';
import {AnnouncementSlot} from '@/components/announcement-slot';
import {AccountNav} from '@/components/account-nav';
import {AccountWelcome} from './welcome';
import Link from 'next/link';
export default async function AccountLayout({children}:{children:React.ReactNode}){if(!configured())return <div className="empty"><h2>Connect Supabase to access your account</h2><Link className="button primary" href="/sign-in">Sign in</Link></div>;const user=await currentUser();if(!user)redirect('/sign-in?next=/account');const s=await db();const {data:p}=await s.from('profiles').select('username').eq('id',user.id).maybeSingle();return <div className="account-layout"><AccountNav username={p?.username||'Customer'} email={user.email||''}/><div className="account-content"><AccountWelcome username={p?.username||'Customer'}/><AnnouncementSlot surface="dashboard"/>{children}</div></div>}

export const metadata={robots:{index:false,follow:false}};

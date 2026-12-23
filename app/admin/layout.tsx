import './editor-refinement.css';
import './admin-forms.css';
import './admin-workspace.css';
import {PanelLeft} from 'lucide-react';
import {Header} from '@/components/header';
import {requireAdmin} from '@/lib/actions';
import {configured,currentUser} from '@/lib/supabase';
import {redirect,notFound} from 'next/navigation';
import {AdminNav} from '@/components/admin-nav';
import Link from 'next/link';
export const dynamic='force-dynamic';
export default async function AdminLayout({children}:{children:React.ReactNode}){if(!configured())return <main className="empty"><h2>Configure Supabase to access admin</h2><Link className="button primary" href="/">Return to store</Link></main>;if(!await currentUser())redirect('/sign-in?next=/admin');if(!await requireAdmin())notFound();return <div className="admin-shell"><AdminNav/><main className="admin-content"><div className="admin-top"><span className="admin-top-label"><PanelLeft size={18}/>Administration</span><Header adminOnly/></div>{children}</main></div>}

export const metadata={robots:{index:false,follow:false}};

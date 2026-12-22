import {Brand} from '@/components/brand';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
export default function AuthLayout({children}:{children:React.ReactNode}){return <main className="auth-shell"><div className="auth-left"><div className="auth-inner"><Link className="auth-back" href="/"><ArrowLeft size={16}/> Back to home</Link><Brand/>{children}</div></div><aside className="auth-brand-panel"><div className="auth-art" aria-hidden="true"><div className="auth-art-shapes"><i/><i/><i/></div></div><div className="auth-brand-copy"><h2>Crafted for creators.<br/><span>Built for what's next.</span></h2><p>Carefully designed themes, website templates and add-ons that give you the freedom to create, customize and build with confidence.</p></div></aside></main>}

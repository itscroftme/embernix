import './auth-refresh.css';
import {Check} from 'lucide-react';
import {Brand} from '@/components/brand';
export default function AuthLayout({children}:{children:React.ReactNode}){
 return <main className="auth-shell"><div className="auth-left"><div className="auth-inner"><Brand/>{children}</div></div><aside className="auth-brand-panel"><div className="auth-brand-copy"><h2>Crafted for creators.<br/>Built for what's next.</h2><p>Carefully designed themes, website templates and add-ons.</p><div className="auth-features">{["Premium digital products","Instant access to purchases","Product updates and support"].map((feature,i)=><div className="auth-feature" key={feature} style={{zIndex:3-i}}><span className="auth-feature-tick"><Check size={15} strokeWidth={2.5}/></span><span>{feature}</span></div>)}</div></div><svg className="auth-mascot" viewBox="0 0 220 220" aria-hidden="true" focusable="false"><circle cx="110" cy="110" r="95" fill="#BBA5FC"/><path d="M40 49 Q65 15 115 24" fill="none" stroke="#D9CAFF" strokeWidth="8" strokeLinecap="round"/><rect x="70" y="68" width="25" height="55" rx="12.5" fill="#292632"/><rect x="125" y="68" width="25" height="55" rx="12.5" fill="#292632"/><circle cx="78" cy="79" r="4" fill="#FFFFFF"/><circle cx="133" cy="79" r="4" fill="#FFFFFF"/></svg></aside></main>
}

export const metadata={robots:{index:false,follow:false}};

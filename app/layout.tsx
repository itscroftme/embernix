import {Suspense} from 'react';
import {NavigationFeedback} from '@/components/navigation-feedback';
import './navigation-feedback.css';
import {CookieConsent} from '@/components/cookie-consent';
import './cookie-consent.css';
import {DM_Sans} from 'next/font/google';
import './globals.css';
import './refinement.css';
import './support-tickets.css';
import './visual-refresh.css';
import './header-refresh.css';
import './theme-system.css';
import './dashboard-typography.css';
import './shared-typography.css';
import './site-toast.css';
import './announcements.css';
const dmSans=DM_Sans({subsets:['latin'],variable:'--font-dm-sans',display:'swap'});
import type {Metadata} from 'next';
import {Toaster} from 'sonner';
import {CartProvider} from '@/components/cart-context';
const title='Embernix | Premium Website Templates & Themes';
const description='Discover premium website templates and themes for your next project.';
export const metadata:Metadata={
 metadataBase:new URL('https://www.embernix.org'),
 title:{default:title,template:'%s | Embernix'},description,
 icons:{icon:'/mark.svg'},
 openGraph:{type:'website',siteName:'Embernix',title,description,images:[{url:'/og-image.png',width:1200,height:630,alt:'Embernix — Premium websites and themes. Crafted for creators and communities.'}]},
 twitter:{card:'summary_large_image',title,description,images:['/og-image.png']}
};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body className={dmSans.variable}><Suspense fallback={null}><NavigationFeedback/></Suspense><CartProvider>{children}</CartProvider><CookieConsent/><Toaster theme="light" position="top-right" visibleToasts={3} expand gap={8} offset={20} mobileOffset={16} style={{width:350}}/></body></html>}

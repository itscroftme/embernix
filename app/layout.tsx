import {CookieConsent} from '@/components/cookie-consent';
import './cookie-consent.css';
import {DM_Sans} from 'next/font/google';
import './globals.css';
import './refinement.css';
import './support-tickets.css';
import './visual-refresh.css';
import './header-refresh.css';
import './theme-system.css';
const dmSans=DM_Sans({subsets:['latin'],variable:'--font-dm-sans',display:'swap'});
import type {Metadata} from 'next';
import {Toaster} from 'sonner';
import {CartProvider} from '@/components/cart-context';
export const metadata:Metadata={metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000'),title:{default:'Embernix | Digital products',template:'%s | Embernix'},description:'Digital products, themes and website templates by Embernix.',icons:{icon:'/mark.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body className={dmSans.variable}><CartProvider>{children}</CartProvider><CookieConsent/><Toaster theme="light" position="top-right" richColors/></body></html>}

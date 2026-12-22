import '@fontsource-variable/inter';
import './globals.css';
import './refinement.css';
import './support-tickets.css';
import type {Metadata} from 'next';
import {Toaster} from 'sonner';
import {CartProvider} from '@/components/cart-context';
export const metadata:Metadata={metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000'),title:{default:'Embernix | Digital products',template:'%s | Embernix'},description:'Digital products, themes and website templates by Embernix.',icons:{icon:'/mark.svg'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><CartProvider>{children}</CartProvider><Toaster theme="dark" position="top-right" richColors/></body></html>}

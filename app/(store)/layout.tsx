import "./public-typography.css";
import {StoreAnalytics} from '@/components/store-analytics';
import {AnnouncementSlot} from '@/components/announcement-slot';
import {Header} from '@/components/header';
import {Footer} from '@/components/footer';
import {catalog} from '@/lib/catalog';
import {preview} from '@/lib/supabase';
export const dynamic='force-dynamic';
export default async function StoreLayout({children}:{children:React.ReactNode}){const {categories}=await catalog();return <div className="store-shell"><StoreAnalytics/><AnnouncementSlot surface="website"/><Header/>{preview()&&<div className="preview-note">Development preview · Sample catalog data</div>}<main className="container main-content">{children}</main><Footer categories={categories}/></div>}

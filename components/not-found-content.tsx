import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import {Brand} from '@/components/brand';
import './not-found-content.css';

export function NotFoundContent(){
 return <section className="en-not-found" aria-labelledby="en-not-found-title">
  <div className="en-not-found-inner">
   <Brand/>
   <h1 id="en-not-found-title">Page not found</h1>
   <p>The page you're looking for isn't available.</p>
   <div className="en-not-found-actions">
    <Link href="/" className="en-not-found-home"><ArrowLeft size={15}/> Go home</Link>
    <Link href="/support" className="en-not-found-support">Support</Link>
   </div>
  </div>
 </section>;
}

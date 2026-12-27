import {publishedPage} from '@/lib/cms-pages';
import Link from 'next/link';
import type {Category} from '@/lib/types';

export async function Footer({categories}:{categories:Category[]}) {
  const about=await publishedPage('about');
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand">
            <Link href="/" className="footer-logo"><img src="/mark.svg" alt="" width="30" height="30"/> <strong>EMBERNIX</strong></Link>
            <p className="footer-slogan">Premium websites and themes for creators, businesses and gaming communities.</p>
            {about&&<Link href="/about" className="footer-about">About us</Link>}
          </div>
          <div>
            <h3>Products</h3>
            <Link href="/products">All products</Link>
            {categories.map(c=><Link key={c.id} href={'/products/'+c.slug}>{c.name}</Link>)}
          </div>
          <div>
            <h3>Resources</h3>
            <Link href="/blog">Blog</Link>
            <Link href="/kb">Knowledge Base</Link>
            <Link href="/support">Support</Link>
            <a href="https://discord.com/invite/pxFuksFQdX" target="_blank" rel="noopener noreferrer">Discord community</a>
          </div>
          <div>
            <h3>Legal</h3>
            <Link href="/terms">Terms of service</Link>
            <Link href="/privacy">Privacy policy</Link>
            <Link href="/refunds">Refund policy</Link>
          </div>
        </div>
        <div className="footer-bottom">© {new Date().getFullYear()} Embernix. All rights reserved.</div>
      </div>
    </footer>
  );
}

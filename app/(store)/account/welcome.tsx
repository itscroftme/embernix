'use client';
import Link from 'next/link';
import {useSelectedLayoutSegment} from 'next/navigation';

// The overview starts with its greeting; account subpages retain their own
// page headings. The dashboard's shared announcement is still mounted once.
export function AccountWelcome({username}:{username:string}) {
 const segment=useSelectedLayoutSegment();
 if(segment!==null)return null;
 return <section className="account-welcome" aria-labelledby="account-welcome-title">
  <svg className="account-welcome-art" viewBox="400 0 240 150" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
   <circle cx="598" cy="125" r="151" fill="#352b4a"/>
   <circle cx="598" cy="125" r="120" fill="#453760"/>
   <circle cx="598" cy="122" r="91" fill="#a78bfa"/>
   <path d="M534 85Q550 49 586 46" fill="none" stroke="#cfbdfc" strokeWidth="7" strokeLinecap="round"/>
   <rect x="563" y="88" width="18" height="40" rx="9" fill="#252035"/>
   <rect x="605" y="88" width="18" height="40" rx="9" fill="#252035"/>
   <circle cx="569" cy="97" r="3.5" fill="#fff"/>
   <circle cx="611" cy="97" r="3.5" fill="#fff"/>
  </svg>
  <div className="account-welcome-copy">
   <h1 id="account-welcome-title">Welcome back, {username}</h1>
   <p>Your purchases, orders and support in one place.</p>
   <Link className="account-welcome-action" href="/account/purchases">My purchases</Link>
  </div>
 </section>
}

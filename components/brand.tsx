import Link from 'next/link';
export function Brand({onClick}:{onClick?:()=>void}={}){return <Link href="/" className="brand" aria-label="Embernix home" onClick={onClick}><img src="/mark.svg" alt="" width="32" height="32"/><span>EMBERNIX</span></Link>}

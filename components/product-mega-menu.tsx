import Link from 'next/link';
import {ArrowRight, ArrowUpRight, CreditCard, Globe, Package, PanelsTopLeft, Server, ShoppingBag} from 'lucide-react';
import type {LucideIcon} from 'lucide-react';
import type {Category} from '@/lib/types';
import {OPEN_CONSENT_EVENT} from '@/lib/cookie-consent';
import './product-mega-menu.css';

// The database controls which categories exist, their names and their URLs.
// These short descriptions are presentation copy, not new catalog records.
const platforms: Record<string, {icon: LucideIcon; description: string; order: number}> = {
  tebex: {icon: ShoppingBag, description: 'Minecraft webstore templates', order: 0},
  pterodactyl: {icon: Server, description: 'Game server panel themes', order: 1},
  paymenter: {icon: CreditCard, description: 'Hosting and billing themes', order: 2},
  websites: {icon: PanelsTopLeft, description: 'Ready-to-use websites', order: 3},
  standalone: {icon: Globe, description: 'Ready-to-use websites', order: 3},
};

const mobileLinks = [
  {href: '/', label: 'Home'},
  {href: '/support', label: 'Support'},
  {href: '/blog', label: 'Blog'},
  {href: '/kb', label: 'Knowledge Base'},
  {href: '/terms', label: 'Terms of service'},
  {href: '/privacy', label: 'Privacy policy'},
  {href: '/refunds', label: 'Refund policy'},
];

export function ProductMegaMenu({categories, onClose}: {categories: Category[]; onClose: () => void}) {
  // The directory is for websites and themes. Add-ons remain in the catalog
  // and on their respective product pages, but are not a featured platform.
  const items = categories
    .filter(category => category.slug !== 'addons')
    .sort((a, b) => (platforms[a.slug]?.order ?? 99) - (platforms[b.slug]?.order ?? 99) || a.position - b.position);

  return (
    <div id="products-menu" className="pd14e-menu" role="region" aria-label="Product categories">
      <div className="pd14e-inner">
        <div className={'pd14e-directory' + (items.length ? '' : ' pd14e-directory-empty')}>
          {items.length > 0 && (
            <div className="pd14e-grid">
              {items.map(category => {
                const platform = platforms[category.slug];
                const Icon = platform?.icon ?? Package;
                return (
                  <Link className="pd14e-category" key={category.id} href={'/products/' + encodeURIComponent(category.slug)} onClick={onClose}>
                    <Icon className="pd14e-category-icon" size={27} aria-hidden="true"/>
                    <span className="pd14e-category-copy">
                      <strong>{category.name}</strong>
                      {platform?.description && <small>{platform.description}</small>}
                    </span>
                    <ArrowUpRight className="pd14e-category-arrow" size={17} aria-hidden="true"/>
                  </Link>
                );
              })}
            </div>
          )}
          <div className="pd14e-catalog">
            <div className="pd14e-catalog-copy">
              <h2>Find your next design.</h2>
              <p>Explore our websites and themes.</p>
            </div>
            <Link className="pd14e-catalog-link" href="/products" onClick={onClose}>
              All products <ArrowRight size={17} aria-hidden="true"/>
            </Link>
          </div>
        </div>
        <div className="pd14e-mobile-links">
          {mobileLinks.map(item => <Link key={item.href} href={item.href} onClick={onClose}>{item.label}</Link>)}
          <button type="button" onClick={() => {onClose(); window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));}}>Cookie preferences</button>
        </div>
      </div>
    </div>
  );
}

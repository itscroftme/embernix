import Link from 'next/link';
import {Star, ImageIcon} from 'lucide-react';
import {money, productHref, type Product} from '@/lib/types';

export function ProductCard({product: p}: {
  product: Product
}) {
  const href = productHref(p);

  return (
    <article className="product-card">
      <Link className="cover" href={href} aria-label={p.title}>
        {p.cover_url
          ? <img src={p.cover_url} alt={p.title}/>
          : <ImageIcon size={40}/>}
      </Link>

      <div className="product-card-content">
        <div className="product-card-heading">
          <Link className="product-title" href={href}>
            {p.title}
          </Link>
          <strong>{money(p.price_cents)}</strong>
        </div>

        <p>{p.summary}</p>

        <div className="card-bottom">
          <div className="rating">
            <Star
              size={16}
              fill={p.review_count ? 'currentColor' : 'none'}
            />
            <span>
              {p.review_count
                ? p.rating.toFixed(1) + ' (' + p.review_count + ')'
                : 'No reviews'}
            </span>
          </div>

          <span>
            {p.purchase_count}{' '}
            {p.purchase_count === 1 ? 'purchase' : 'purchases'}
          </span>
        </div>
      </div>
    </article>
  );
}
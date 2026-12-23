import {Star, ImageIcon} from 'lucide-react';
import {money, productHref, type Product} from '@/lib/types';

export function ProductCard({product: p}: {
  product: Product
}) {
  const href = productHref(p);

  return (
    <article className="product-card">
      <a className="cover" href={href} aria-label={p.title}>
        {p.cover_url
          ? <img src={p.cover_url} alt={p.title}/>
          : <ImageIcon size={40}/>}
      </a>

      <div className="product-card-content">
        <div className="product-card-heading">
          <a className="product-title" href={href}>
            {p.title}
          </a>
          <strong>{money(p.price_cents)}</strong>
        </div>

        <p>{p.summary}</p>

        <div className="card-bottom">
          <div className="rating" role="img" aria-label={p.review_count ? `${p.rating.toFixed(1)} out of 5 stars` : 'No reviews'} title={p.review_count ? `${p.rating.toFixed(1)} out of 5 stars` : 'No reviews'} style={{display:'flex',alignItems:'center',gap:3}}>
            {[1, 2, 3, 4, 5].map(star => (
              <Star key={star} size={16} aria-hidden="true"
                color={p.review_count && Math.round(p.rating) >= star ? 'currentColor' : '#B5B1BF'}
                fill={p.review_count && Math.round(p.rating) >= star ? 'currentColor' : 'none'}
              />
            ))}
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
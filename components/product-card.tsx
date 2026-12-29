import {Star, ImageIcon} from 'lucide-react';
import {money, productHref, type Product} from '@/lib/types';

export function ProductCard({product: p}: {product: Product}) {
  const href = productHref(p);
  const rating = p.review_count ? `${p.rating.toFixed(1)} out of 5 stars (${p.review_count} reviews)` : 'No reviews';

  return (
    <article className="product-card">
      <a className="cover" href={href} aria-label={p.title}>
        {p.cover_url
          ? <img src={p.cover_url} alt="" width={640} height={360}/>
          : <ImageIcon size={36} aria-hidden="true"/>}
      </a>
      <div className="product-card-content">
        <a className="product-title" href={href} title={p.title}>{p.title}</a>
        <div className="card-bottom">
          <strong className="product-card-price">{money(p.price_cents)}</strong>
          <div className="product-card-rating" role="img" aria-label={rating} title={rating}>
            {[1, 2, 3, 4, 5].map(star => (
              <Star key={star} size={15} aria-hidden="true"
                className={p.review_count && Math.round(p.rating) >= star ? 'is-filled' : undefined}
              />
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}

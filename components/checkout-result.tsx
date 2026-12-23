'use client';

import {track} from './store-analytics';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {useCart} from './cart-context';

export function CheckoutResult({
  paid, pending, productIds
}: {
  paid: boolean;
  pending: boolean;
  productIds: string[];
}) {
  useEffect(()=>{if(paid){const order=new URLSearchParams(location.search).get("order");if(order)track("paid","/checkout/result",order)}},[paid]);
  const router = useRouter();
  const {ready, removeMany} = useCart();

  useEffect(() => {
    if (paid && ready) {
      removeMany(productIds);
    }
  }, [paid, ready, productIds, removeMany]);

  useEffect(() => {
    if (!pending) return;

    let count = 0;

    const timer = setInterval(() => {
      if (++count > 20) {
        clearInterval(timer);
        return;
      }
      router.refresh();
    }, 3000);

    return () => clearInterval(timer);
  }, [pending, router]);

  return pending ? (
    <button
      className="button secondary"
      onClick={() => router.refresh()}
    >
      Refresh payment status
    </button>
  ) : null;
}
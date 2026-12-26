'use client';

import {
  createContext, useCallback, useContext,
  useEffect, useLayoutEffect, useRef, useState
} from 'react';
import {toast} from '@/components/site-toast';
import type {Product} from '@/lib/types';

type Cart = {
  ids: string[];
  ready: boolean;
  add: (p: Product) => void;
  remove: (id: string) => void;
  removeMany: (ids: string[]) => void;
  clear: () => void;
};

const Context = createContext<Cart>({
  ids: [],
  ready: false,
  add: () => {},
  remove: () => {},
  removeMany: () => {},
  clear: () => {}
});

export function CartProvider({children}: {
  children: React.ReactNode
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const current = useRef<string[]>([]);

  useLayoutEffect(() => {
    try {
      const x = JSON.parse(
        localStorage.getItem('embernix-cart') || '[]'
      );
      if (Array.isArray(x)) {
        current.current = [...new Set<string>(
          x.filter(v => typeof v === 'string')
        )];
      }
    } catch {}

    setIds(current.current);
    setReady(true);
  }, []);

  const commit = useCallback((next: string[]) => {
    current.current = next;
    setIds(next);
    try {
      localStorage.setItem(
        'embernix-cart', JSON.stringify(next)
      );
    } catch {}
  }, []);

  const removeMany = useCallback((items: string[]) => {
    const next = current.current.filter(
      id => !items.includes(id)
    );
    if (next.length !== current.current.length) {
      commit(next);
    }
  }, [commit]);

  const remove = useCallback(
    (id: string) => removeMany([id]),
    [removeMany]
  );

  return (
    <Context.Provider value={{
      ids,
      ready,
      add: p => {
        if (!ready) return;
        if (current.current.includes(p.id)) {
          toast.info('Already in your cart');
          return;
        }
        commit([...current.current, p.id]);
        toast.success('Added to cart');
      },
      remove,
      removeMany,
      clear: () => commit([])
    }}>
      {children}
    </Context.Provider>
  );
}

export const useCart = () => useContext(Context);

export function CartOwnershipSync({ownedIds}: {
  ownedIds: string[]
}) {
  const {ready, ids, removeMany} = useCart();

  useEffect(() => {
    if (ready && ids.some(
      id => ownedIds.includes(id)
    )) {
      removeMany(ownedIds);
    }
  }, [ready, ids, ownedIds, removeMany]);

  return null;
}
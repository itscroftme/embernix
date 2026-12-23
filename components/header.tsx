import {HeaderActions} from './header-actions';
import {CartOwnershipSync} from './cart-context';
import {currentUser, db} from '@/lib/supabase';
import {catalog} from '@/lib/catalog';
import type {Notice} from '@/lib/types';

export async function Header({adminOnly=false}:{adminOnly?:boolean}={}) {
  const [user, {categories}] = await Promise.all([
    currentUser(), catalog()
  ]);

  let notices: Notice[] = [];
  let ownedIds: string[] = [];
  let unread = 0;
  let username = '';
  let admin = false;

  if (user) {
    const s = await db();

    const [p, n, u, owned] = await Promise.all([
      s.from('profiles')
        .select('username,role')
        .eq('id', user.id).maybeSingle(),

      s.from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', {ascending: false})
        .limit(5),

      s.from('notifications')
        .select('id', {count: 'exact', head: true})
        .eq('user_id', user.id)
        .is('read_at', null),

      s.from('purchases')
        .select('product_id')
        .eq('user_id', user.id)
        .eq('active', true)
    ]);

    username = p.data?.username ?? 'Account';
    admin = p.data?.role === 'admin';
    notices = n.data ?? [];
    unread = u.count ?? 0;

    if (!owned.error) {
      ownedIds = owned.data?.map(
        x => x.product_id
      ) ?? [];
    }
  }

  return (
    <header className={adminOnly?"site-header admin-shared-header":"site-header"}>
      <div className="container">
        <CartOwnershipSync ownedIds={ownedIds}/>
        <HeaderActions
          categories={categories}
          adminOnly={adminOnly}
          username={username}
          email={user?.email ?? ''}
          admin={admin}
          userId={user?.id}
          notices={notices}
          unread={unread}
        />
      </div>
    </header>
  );
}
import type { ComponentPropsWithRef } from 'react';
/** Compound search field: the wrapper owns the border and focus indicator. */
export function UISearchField({className, ...props}: ComponentPropsWithRef<'label'>) {
  return <label {...props} className={['ember-ui-search', className].filter(Boolean).join(' ')} />;
}

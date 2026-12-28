'use client';
import type { ComponentPropsWithRef, KeyboardEvent } from 'react';
/** Disclosure panel for navigation links and actions, not an ARIA application menu. */
export function UIDropdown({onKeyDown,...props}: ComponentPropsWithRef<'div'>) {
  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || !['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)')).filter(item=>item.getClientRects().length>0);
    if (!items.length) return;
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key==='Home'?0:event.key==='End'?items.length-1:event.key==='ArrowDown'?(index+1)%items.length:(index<=0?items.length-1:index-1);
    event.preventDefault(); items[next]?.focus();
  }
  return <div {...props} onKeyDown={handleKey} />;
}

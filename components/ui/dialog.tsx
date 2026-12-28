import type { ComponentPropsWithRef } from 'react';
/** Native top-layer dialog; existing showModal/close and cancel handlers remain authoritative. */
export function UIDialog(props: ComponentPropsWithRef<'dialog'>) {
  return <dialog {...props} />;
}

import type { ComponentPropsWithRef } from 'react';
export type UIButtonProps = ComponentPropsWithRef<'button'>;
/** Native button semantics, including implicit form submission, are preserved. */
export function UIButton(props: UIButtonProps) {
  return <button {...props} />;
}

import type { ComponentPropsWithRef } from 'react';
export type UIInputProps = ComponentPropsWithRef<'input'>;
/** Retains native validation, refs, file inputs and form serialization. */
export function UIInput(props: UIInputProps) {
  return <input {...props} />;
}

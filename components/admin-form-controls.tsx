'use client';

import {
  useState,
  useEffect,
  useRef,
  Children,
  isValidElement
} from 'react';
import { ChevronDown } from 'lucide-react';

export function AdminSelect({
  children,
  name,
  value,
  defaultValue,
  onChange,
  required,
  disabled = false,
  ...rest
}: {
  children: React.ReactNode;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: { target: { value: string } }) => void;
  required?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const options = Children.toArray(children)
    .flatMap((x: any) => Array.isArray(x) ? x : [x])
    .filter(isValidElement)
    .map((x: any) => ({
      value: String(x.props.value ?? ''),
      label: x.props.children,
      disabled: x.props.disabled
    }));

  const [local, setLocal] = useState(
    String(defaultValue ?? options[0]?.value ?? '')
  );

  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = value ?? local;

  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('pointerdown', close);

    return () =>
      document.removeEventListener('pointerdown', close);
  }, []);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  return (
    <div
      className="af-select"
      ref={root}
      onBlur={e => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <input
        className="af-validation"
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        value={current}
        required={required}
        disabled={disabled}
        onChange={() => {}}
        onFocus={() =>
          root.current?.querySelector('button')?.focus()
        }
      />

      <button
        type="button"
        disabled={disabled}
        aria-label={rest['aria-label'] || name}
        aria-expanded={open && !disabled}
        onClick={() => {
          if (!disabled) setOpen(!open);
        }}
        onKeyDown={e => {
          if (disabled) return;

          if (e.key === 'Escape') {
            setOpen(false);
          }

          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);

            requestAnimationFrame(() =>
              root.current
                ?.querySelector<HTMLButtonElement>(
                  '[role=option]:not(:disabled)'
                )
                ?.focus()
            );
          }
        }}
      >
        {options.find(o => o.value === current)?.label ||
          'Select option'}

        <ChevronDown size={16} />
      </button>

      {open && !disabled && (
        <div
          className="af-options"
          role="listbox"
          onKeyDown={e => {
            const items = Array.from(
              e.currentTarget.querySelectorAll<HTMLButtonElement>(
                'button:not(:disabled)'
              )
            );

            const i = items.indexOf(
              document.activeElement as HTMLButtonElement
            );

            if (
              e.key === 'ArrowDown' ||
              e.key === 'ArrowUp'
            ) {
              e.preventDefault();

              if (!items.length) return;

              items[
                (
                  i +
                  (e.key === 'ArrowDown' ? 1 : -1) +
                  items.length
                ) % items.length
              ]?.focus();
            }

            if (e.key === 'Escape') {
              setOpen(false);
              root.current?.querySelector('button')?.focus();
            }
          }}
        >
          {options.map(o => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={current === o.value}
              disabled={disabled || o.disabled}
              onClick={() => {
                if (disabled || o.disabled) return;

                setLocal(o.value);
                onChange?.({
                  target: { value: o.value }
                });

                setOpen(false);
                root.current?.querySelector('button')?.focus();
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function EditorTabs({
  tabs,
  value,
  onChange
}: {
  tabs: string[];
  value: string;
  onChange: (s: string) => void;
}) {
  return (
    <div
      className="af-tabs"
      role="group"
      aria-label="Editor sections"
    >
      {tabs.map(t => (
        <button
          type="button"
          key={t}
          aria-pressed={value === t}
          onClick={() => onChange(t)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
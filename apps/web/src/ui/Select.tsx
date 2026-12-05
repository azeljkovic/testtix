import type { ComponentProps } from 'react';

/**
 * A native `<select>` with its own chevron. Browsers draw the native arrow against the border
 * whatever the padding, so the select hides it (`appearance-none`) and this draws one inside the
 * padding instead. `className` styles the select; `containerClassName` sizes the wrapper (a fixed
 * width goes there, since the select fills it).
 */
export function Select({
  className = '',
  containerClassName = '',
  ...props
}: ComponentProps<'select'> & { containerClassName?: string }) {
  return (
    <div className={`relative ${containerClassName}`}>
      <select {...props} className={`peer w-full appearance-none pr-10 ${className}`} />
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-neutral-900 peer-disabled:text-neutral-600"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 6l5 5 5-5" />
      </svg>
    </div>
  );
}

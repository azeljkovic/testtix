import type { ReactNode } from 'react';

export type BadgeTone = 'success' | 'danger' | 'warning' | 'neutral' | 'info';

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: 'border-emerald-700 bg-emerald-50 text-emerald-900',
  danger: 'border-red-700 bg-red-50 text-red-900',
  warning: 'border-amber-600 bg-amber-50 text-amber-900',
  neutral: 'border-neutral-500 bg-neutral-100 text-neutral-800',
  info: 'border-neutral-900 bg-yellow-400 text-neutral-900 scheme-light',
};

/** A short status label (on sale, confirmed, draft). Always text, never colour alone. */
export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return (
    <span
      className={`inline-block border px-2 py-0.5 font-mono text-sm font-medium whitespace-nowrap uppercase ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

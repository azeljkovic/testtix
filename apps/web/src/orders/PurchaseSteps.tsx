export type PurchaseStep = 'choose' | 'checkout' | 'pay' | 'tickets';

const STEP_LABELS: Record<PurchaseStep, string> = {
  choose: 'Choose',
  checkout: 'Check out',
  pay: 'Pay',
  tickets: 'Tickets',
};

const STEPS: readonly PurchaseStep[] = ['choose', 'checkout', 'pay', 'tickets'];

/** Steps without the payment page: a free order goes from checkout straight to its tickets. */
const FREE_STEPS: readonly PurchaseStep[] = ['choose', 'checkout', 'tickets'];

interface PurchaseStepsProps {
  current: PurchaseStep;
  /** A free order has no "Pay" step. */
  free?: boolean;
  className?: string;
}

/**
 * Where the customer is in a purchase: an ordered list named "Purchase steps", the current step
 * marked `aria-current="step"` and the steps before it "done". Not links: each page has its own
 * way back.
 */
export function PurchaseSteps({ current, free = false, className = '' }: PurchaseStepsProps) {
  const steps = free ? FREE_STEPS : STEPS;
  const currentIndex = Math.max(steps.indexOf(current), 0);
  return (
    <ol
      aria-label="Purchase steps"
      className={`grid max-w-2xl gap-2 font-mono text-sm ${
        steps.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
      } ${className}`}
    >
      {steps.map((step, index) => {
        const state = index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'next';
        return (
          <li
            key={step}
            aria-current={state === 'current' ? 'step' : undefined}
            className={`flex flex-col items-start gap-1 border-t-4 pt-2 sm:flex-row sm:items-center sm:gap-2 ${STEP_CLASS[state]}`}
          >
            <span
              aria-hidden="true"
              className={`flex size-6 shrink-0 items-center justify-center border ${MARKER_CLASS[state]}`}
            >
              {state === 'done' ? '✓' : (index + 1).toString()}
            </span>
            <span className="min-w-0">
              {STEP_LABELS[step]}
              {state === 'done' && <span className="sr-only">, done</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

type StepState = 'done' | 'current' | 'next';

const STEP_CLASS: Record<StepState, string> = {
  done: 'border-neutral-900 text-neutral-900',
  current: 'border-yellow-400 font-semibold text-neutral-900',
  next: 'border-neutral-300 text-neutral-600',
};

const MARKER_CLASS: Record<StepState, string> = {
  done: 'border-neutral-900 bg-neutral-900 text-white',
  current: 'border-neutral-900 bg-yellow-400 text-neutral-900 scheme-light',
  next: 'border-neutral-400 text-neutral-600',
};

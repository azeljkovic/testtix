import { screen, within } from '@testing-library/react';

/**
 * The "Purchase steps" list as a screen reader reads it (its `aria-hidden` numbers and ticks left
 * out), the current step marked: `['Choose, done', 'Check out (current)', 'Pay', 'Tickets']`.
 */
export function purchaseSteps(): string[] {
  return within(screen.getByRole('list', { name: 'Purchase steps' }))
    .getAllByRole('listitem')
    .map((item) => {
      const copy = item.cloneNode(true) as HTMLElement;
      for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
      const text = copy.textContent;
      return item.getAttribute('aria-current') === 'step' ? `${text} (current)` : text;
    });
}

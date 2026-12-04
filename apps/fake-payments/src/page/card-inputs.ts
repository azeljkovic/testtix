/**
 * As-you-type formatting for the payment page's card fields. The page works without it (the
 * server validates every field); the script only keeps what is typed in shape.
 *
 * The functions below are served as the page's script (`PAY_JS`, `/assets/pay.js`) from their own
 * source text, so they may use only each other and browser globals, and no syntax the compiler
 * would rewrite into helpers.
 */

/** Digits only, at most 16, in groups of four: "4242424242424242" → "4242 4242 4242 4242". */
export function formatCardNumberInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/**
 * MM/YY: the slash is added once the month is complete, so typing goes straight on to the year.
 * A first digit of 2–9 (or "1/") can only be a one-digit month, so it gets its leading zero.
 * While deleting, a removed slash isn't added back, so Backspace can go past it.
 */
export function formatExpiryInput(value: string, deleting: boolean): string {
  let digits = value.replace(/\D/g, '');
  if (/^[2-9]/.test(digits) || /^1\s*\//.test(value)) digits = '0' + digits;
  digits = digits.slice(0, 4);
  if (digits.length > 2) return digits.slice(0, 2) + '/' + digits.slice(2);
  if (digits.length === 2 && (!deleting || /\/\s*$/.test(value))) return digits + '/';
  return digits;
}

/** Digits only, at most 3. */
export function formatCvcInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 3);
}

/** The parts of an `<input>` the script uses (this package has no DOM types). */
export interface TextInput {
  value: string;
  selectionStart: number | null;
  setSelectionRange(start: number, end: number): void;
  addEventListener(type: 'input', listener: (event: { inputType?: string }) => void): void;
}

export interface PageDocument {
  getElementById(id: string): TextInput | null;
}

/** Formats the card fields on every change, keeping the caret after the same digit. */
export function enhanceCardForm(doc: PageDocument): void {
  function bind(id: string, format: (value: string, deleting: boolean) => string): void {
    const input = doc.getElementById(id);
    if (input === null) return;
    input.addEventListener('input', function (event) {
      const before = input.value;
      const caret = input.selectionStart === null ? before.length : input.selectionStart;
      const deleting = typeof event.inputType === 'string' && event.inputType.startsWith('delete');
      const after = format(before, deleting);
      if (after === before) return;
      input.value = after;
      let position = after.length;
      if (caret < before.length) {
        const digitsBefore = before.slice(0, caret).replace(/\D/g, '').length;
        let seen = 0;
        position = 0;
        while (position < after.length && seen < digitsBefore) {
          if (/\d/.test(after.charAt(position))) seen += 1;
          position += 1;
        }
      }
      input.setSelectionRange(position, position);
    });
  }
  bind('cardNumber', formatCardNumberInput);
  bind('expiry', formatExpiryInput);
  bind('cvc', formatCvcInput);
}

/** The payment page's only script, served at `/assets/pay.js` (the CSP allows no inline scripts). */
export const PAY_JS = [
  '"use strict";',
  formatCardNumberInput.toString(),
  formatExpiryInput.toString(),
  formatCvcInput.toString(),
  enhanceCardForm.toString(),
  'enhanceCardForm(document);',
  '',
].join('\n');

import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

import {
  enhanceCardForm,
  formatCardNumberInput,
  formatCvcInput,
  formatExpiryInput,
  PAY_JS,
  type PageDocument,
  type TextInput,
} from './card-inputs.js';

describe('formatCardNumberInput', () => {
  it.each([
    ['', ''],
    ['4242', '4242'],
    ['42424', '4242 4'],
    ['4242424242424242', '4242 4242 4242 4242'],
    ['4242-4242 4242x4242', '4242 4242 4242 4242'],
    ['4242 4242 4242 4242 9', '4242 4242 4242 4242'],
    ['42424242424242429999', '4242 4242 4242 4242'],
  ])('%j → %j', (value, expected) => {
    expect(formatCardNumberInput(value)).toBe(expected);
  });
});

describe('formatExpiryInput', () => {
  it.each([
    ['', ''],
    ['1', '1'],
    ['0', '0'],
    ['12', '12/'],
    ['123', '12/3'],
    ['12/3', '12/3'],
    ['1229', '12/29'],
    ['12/299', '12/29'],
    ['4', '04/'],
    ['1/', '01/'],
    ['1/2', '01/2'],
    ['ab', ''],
  ])('typing %j → %j', (value, expected) => {
    expect(formatExpiryInput(value, false)).toBe(expected);
  });

  it('lets Backspace remove the slash', () => {
    expect(formatExpiryInput('12', true)).toBe('12');
    expect(formatExpiryInput('1', true)).toBe('1');
    expect(formatExpiryInput('12/', true)).toBe('12/');
  });
});

describe('formatCvcInput', () => {
  it.each([
    ['', ''],
    ['12', '12'],
    ['1a2', '12'],
    ['1234', '123'],
  ])('%j → %j', (value, expected) => {
    expect(formatCvcInput(value)).toBe(expected);
  });
});

class FakeInput implements TextInput {
  selectionStart: number | null = null;
  private listener: ((event: { inputType?: string }) => void) | undefined;

  constructor(public value = '') {}

  setSelectionRange(start: number): void {
    this.selectionStart = start;
  }

  addEventListener(_type: 'input', listener: (event: { inputType?: string }) => void): void {
    this.listener = listener;
  }

  /** What the browser does: the new value and caret first, then the `input` event. */
  type(value: string, caret = value.length, inputType = 'insertText'): void {
    this.value = value;
    this.selectionStart = caret;
    this.listener?.({ inputType });
  }
}

function fakePage() {
  const inputs = {
    cardNumber: new FakeInput(),
    expiry: new FakeInput(),
    cvc: new FakeInput(),
  };
  const doc: PageDocument = {
    getElementById: (id) => (id in inputs ? inputs[id as keyof typeof inputs] : null),
  };
  return { doc, inputs };
}

describe('enhanceCardForm', () => {
  it('formats each field as it is typed, with the caret at the end', () => {
    const { doc, inputs } = fakePage();
    enhanceCardForm(doc);

    inputs.cardNumber.type('42424');
    expect(inputs.cardNumber).toMatchObject({ value: '4242 4', selectionStart: 6 });
    inputs.expiry.type('12');
    expect(inputs.expiry).toMatchObject({ value: '12/', selectionStart: 3 });
    inputs.expiry.type('12', 2, 'deleteContentBackward');
    expect(inputs.expiry).toMatchObject({ value: '12', selectionStart: 2 });
    inputs.cvc.type('1234');
    expect(inputs.cvc).toMatchObject({ value: '123', selectionStart: 3 });
  });

  it('keeps the caret after the same digit when editing in the middle', () => {
    const { doc, inputs } = fakePage();
    enhanceCardForm(doc);

    // "4242 4242" with a 9 typed after the third digit.
    inputs.cardNumber.type('42492 4242', 4);
    expect(inputs.cardNumber).toMatchObject({ value: '4249 2424 2', selectionStart: 4 });
    // ...and after the fourth: the caret goes past the new space.
    inputs.cardNumber.type('424242 4242', 5);
    expect(inputs.cardNumber).toMatchObject({ value: '4242 4242 42', selectionStart: 6 });
  });

  it('leaves a field alone when nothing changes, and skips missing fields', () => {
    const { inputs } = fakePage();
    enhanceCardForm({ getElementById: (id) => (id === 'cvc' ? inputs.cvc : null) });
    inputs.cvc.type('12', 1);
    expect(inputs.cvc).toMatchObject({ value: '12', selectionStart: 1 });
  });
});

describe('PAY_JS', () => {
  it('runs on its own and formats the page', () => {
    const { doc, inputs } = fakePage();
    runInNewContext(PAY_JS, { document: doc });

    inputs.cardNumber.type('4242424242424242');
    expect(inputs.cardNumber.value).toBe('4242 4242 4242 4242');
    inputs.expiry.type('4');
    expect(inputs.expiry.value).toBe('04/');
    inputs.cvc.type('9x99');
    expect(inputs.cvc.value).toBe('999');
  });
});

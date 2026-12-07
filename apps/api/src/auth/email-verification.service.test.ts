import { describe, expect, it } from 'vitest';

import { formatHours, formatMinutes } from './email-verification.service.js';

describe('formatHours', () => {
  it.each([
    [1, '1 hour'],
    [24, '24 hours'],
  ])('formats %d as %s', (hours, text) => {
    expect(formatHours(hours)).toBe(text);
  });
});

describe('formatMinutes', () => {
  it.each([
    [1, '1 minute'],
    [5, '5 minutes'],
    [60, '1 hour'],
    [90, '90 minutes'],
    [1440, '24 hours'],
  ])('formats %d as %s', (minutes, text) => {
    expect(formatMinutes(minutes)).toBe(text);
  });
});

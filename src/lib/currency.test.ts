import { describe, expect, it } from 'vitest';
import { money } from './currency';

describe('USD task amounts', () => {
  it('formats a $50 task with the dollar prefix and two decimals', () => {
    expect(money(50)).toBe('$50.00');
    expect(money(50.5)).toBe('$50.50');
    expect(money(0)).toBe('$0.00');
    expect(money(1250)).toBe('$1,250.00');
  });
});
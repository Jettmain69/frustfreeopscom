import { describe, expect, it } from 'vitest';
import { taskAmountOwed } from './checkout';

describe('taskAmountOwed', () => {
  it('adds approved price and platform fee', () => { expect(taskAmountOwed(50, 4)).toBe(54); });
  it('rounds to cents', () => { expect(taskAmountOwed(10.1, 1.005)).toBe(11.11); });
  it('treats a missing fee as zero', () => { expect(taskAmountOwed(25, null)).toBe(25); });
});

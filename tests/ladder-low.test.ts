import { expect, it } from 'vitest';
import { clearRate } from './ladder';

it('the fifth level is harder than none', () => {
  expect(clearRate(5)).toBeLessThan(clearRate(0));
});

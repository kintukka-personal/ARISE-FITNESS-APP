import { expect, it } from 'vitest';
import { ASCENSION_RULED } from '@/data/ascension';
import { clearRate } from './ladder';

it('the last level is harder than the fifth', () => {
  expect(clearRate(ASCENSION_RULED)).toBeLessThan(clearRate(5));
});

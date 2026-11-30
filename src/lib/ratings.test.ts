import { expect, it } from 'vitest';
import { emptyFactorScores, factorAverage, validFactorScores } from './ratings';
it('requires five integer scores from 1 to 5', () => {
  expect(validFactorScores(emptyFactorScores)).toBe(false);
  const scores = { quality_of_work: 1, timely_delivery: 2, communication: 3, professionalism_reliability: 4, technical_competence: 5 };
  expect(validFactorScores(scores)).toBe(true);
  expect(validFactorScores({ ...scores, communication: 6 })).toBe(false);
  expect(validFactorScores({ ...scores, communication: 1.5 })).toBe(false);
});
it('averages all five factors without rounding each rating', () => {
  expect(factorAverage({ quality_of_work: 5, timely_delivery: 4, communication: 3, professionalism_reliability: 2, technical_competence: 2 })).toBe(3.2);
});
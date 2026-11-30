export const RATING_FACTORS = [
  { key: 'quality_of_work', label: 'Quality of Work' },
  { key: 'timely_delivery', label: 'Timely Delivery' },
  { key: 'communication', label: 'Communication' },
  { key: 'professionalism_reliability', label: 'Professionalism & Reliability' },
  { key: 'technical_competence', label: 'Technical Competence' },
] as const;
export type FactorKey = typeof RATING_FACTORS[number]['key'];
export type FactorScores = Record<FactorKey, number>;
export const emptyFactorScores: FactorScores = { quality_of_work: 0, timely_delivery: 0, communication: 0, professionalism_reliability: 0, technical_competence: 0 };
export function validFactorScores(scores: FactorScores) {
  return RATING_FACTORS.every(({ key }) => Number.isInteger(scores[key]) && scores[key] >= 1 && scores[key] <= 5);
}
export function factorAverage(scores: FactorScores) {
  return RATING_FACTORS.reduce((sum, { key }) => sum + scores[key], 0) / 5;
}
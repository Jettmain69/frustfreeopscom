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

/** Star labels, lowest to highest, for a five-point question. */
const STANDARD_SCALE = ['Poor', 'Below Expectations', 'Good', 'Very Good', 'Excellent'] as const;
export type RatingQuestion = { key: FactorKey; label: string; question: string; scale: readonly [string, string, string, string, string] };
/** What a worker is asked about a client. Each answer is stored in the matching five-factor column, so averages and review rules stay the same. */
export const CLIENT_RATING_QUESTIONS: RatingQuestion[] = [
  { key: 'communication', label: 'Clear requirements', question: 'How effectively did the client communicate project requirements, expectations and changes?', scale: STANDARD_SCALE },
  { key: 'professionalism_reliability', label: 'Professionalism & conduct', question: "How would you rate the client's professionalism and conduct throughout the project?", scale: STANDARD_SCALE },
  { key: 'timely_delivery', label: 'Timely responses', question: "How timely was the client's communication and response to queries or clarifications?", scale: ['Rarely Responsive', 'Slow to Respond', 'Moderately Responsive', 'Very Responsive', 'Extremely Responsive'] },
  { key: 'quality_of_work', label: 'Fairness & cooperation', question: 'How fair and cooperative was the client during project execution, including feedback and revision requests?', scale: ['Very Uncooperative', 'Occasionally Uncooperative', 'Reasonably Cooperative', 'Very Fair and Cooperative', 'Extremely Fair and Cooperative'] },
  { key: 'technical_competence', label: 'Would recommend', question: 'How likely are you to recommend this client to other professionals on FrustFreeOps based on your experience?', scale: ['Strongly Not Recommended', 'Not Recommended', 'Neutral', 'Recommend', 'Highly Recommend'] },
];
/** Factor names to show for a rating: a worker's rating of a client uses the client questions. */
export const ratingLabelsFor = (ratedBy: 'client' | 'worker'): { key: FactorKey; label: string }[] => ratedBy === 'worker' ? CLIENT_RATING_QUESTIONS : [...RATING_FACTORS];

/** "Based on 1 rating" / "Based on 4 ratings" / "Not rated yet", for the approval confirmation. */
export const ratingSummaryText = (count: number) => count <= 0 ? 'Not rated yet' : `Based on ${count} ${count === 1 ? 'rating' : 'ratings'}`;

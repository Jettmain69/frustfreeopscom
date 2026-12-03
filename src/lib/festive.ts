/** The Christmas decorations show from 1 December to 6 January (local time) and switch themselves off afterwards. */
export const isFestiveSeason = (now: Date = new Date()): boolean => {
  const month = now.getMonth(), day = now.getDate();
  return month === 11 || (month === 0 && day <= 6);
};

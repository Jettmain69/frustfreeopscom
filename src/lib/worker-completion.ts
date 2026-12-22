// Four equally weighted, saved professional fields. Zero years is valid.
export type Professional = {
  bio: string | null;
  portfolio_url: string | null;
  skills: string[] | null;
  years_experience: number | null;
};
const meaningful = (s?: string | null) =>
  !!s?.trim() &&
  /[\p{L}\p{N}]/u.test(s) &&
  !/^(n\/?a|none|null|unknown|placeholder|tbd|not (provided|applicable)|test|sample|-)$/i.test(s.trim());
export function workerCompletion(p: Professional) {
  const missing: { id: string; label: string }[] = [];
  if (!meaningful(p.bio)) missing.push({ id: "pp-bio", label: "Short bio" });
  if (!p.skills?.some(meaningful)) missing.push({ id: "pp-tag", label: "Skill tags" });
  if (
    p.years_experience == null ||
    !Number.isInteger(p.years_experience) ||
    p.years_experience < 0 ||
    p.years_experience > 60
  )
    missing.push({ id: "pp-years", label: "Years of experience" });
  let portfolio = false;
  try {
    const u = new URL(p.portfolio_url?.trim() ?? "");
    portfolio =
      /^https?:$/.test(u.protocol) &&
      u.hostname.includes(".") &&
      !/(^|\.)example\.(com|net|org|test)$/.test(u.hostname);
  } catch {
    /* incomplete link */
  }
  if (!portfolio) missing.push({ id: "pp-url", label: "Portfolio link" });
  return { percent: 100 - 25 * missing.length, missing };
}

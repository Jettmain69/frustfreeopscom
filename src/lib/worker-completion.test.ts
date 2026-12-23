import { expect, it } from "vitest";
import { workerCompletion } from "./worker-completion";

it("ignores placeholders, blank tags and sample URLs", () => {
  const p = {
    bio: " N/A ",
    skills: ["  ", "none"],
    years_experience: null,
    portfolio_url: "https://example.com/profile",
  };
  expect(workerCompletion(p).percent).toBe(0);
  expect(workerCompletion({ ...p, skills: [] }).missing[0].id).toBe("pp-bio");
});
it("counts saved professional details including zero years and nothing financial", () => {
  const p = {
    bio: "Logo designer",
    years_experience: 0,
    skills: ["Illustration"],
    portfolio_url: "https://behance.net/designer",
  };
  expect(workerCompletion(p)).toEqual({ percent: 100, missing: [] });
  const partial = workerCompletion({ ...p, skills: [] });
  expect(partial.percent).toBe(75);
  expect(partial.missing[0].id).toBe("pp-tag");
});

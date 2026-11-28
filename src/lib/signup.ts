import { z } from "zod";

export const SIGNUP_CATEGORIES = ["Data Entry", "Customer Support", "Research", "Content Writing", "Design", "Virtual Assistance", "Social Media", "Translation", "Other"] as const;

export const signupBasicsSchema = z.object({
  name: z.string().trim().min(1, "Enter your name."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter a password."),
  role: z.enum(["client", "worker"], { errorMap: () => ({ message: "Choose Client or Worker." }) }),
});

export const addSkill = (skills: string[], value: string) => {
  const skill = value.trim();
  return skill && !skills.some((item) => item.toLowerCase() === skill.toLowerCase()) ? [...skills, skill] : skills;
};

export const signupPreferences = (role: "client" | "worker", categories: string[], skills: string[], otherTasks: string, skip = false) => ({
  work_categories: skip ? [] : categories,
  skills: skip || role === "client" ? [] : skills,
  other_tasks: skip || role === "client" ? null : otherTasks.trim() || null,
});
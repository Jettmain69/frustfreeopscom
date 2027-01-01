/** Presentation only: never use this to rewrite stored roles, member content or identifiers. */
export function professionalWording(text: string): string {
  return text.replace(/\b(workers?|freelancers?)\b/gi, word => {
    const replacement = /s$/i.test(word) ? 'professionals' : 'professional';
    if (word === word.toUpperCase()) return replacement.toUpperCase();
    return word[0] === word[0].toUpperCase() ? replacement[0].toUpperCase() + replacement.slice(1) : replacement;
  });
}

/** Account values remain client/worker; only the label changes. */
export function memberRoleLabel(role: string | null | undefined, fallback = 'Member'): string {
  if (!role) return fallback;
  if (role === 'worker' || role === 'freelancer') return 'Professional';
  if (role === 'client') return 'Client';
  return role;
}
/** A sign-in needs the authenticator code when the account has 2-step sign-in on and this session has not passed it yet. */
export const needsSecondStep = (currentLevel?: string | null, nextLevel?: string | null) => nextLevel === "aal2" && currentLevel !== "aal2";

/** Sign-in codes are digits only: 6 for an authenticator app, 6 to 8 for an emailed code. */
export const isAuthenticatorCode = (value: string) => /^\d{6}$/.test(value.trim());
export const isEmailCode = (value: string) => /^\d{6,8}$/.test(value.trim());

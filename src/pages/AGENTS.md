- Signup requires an ISO country (signupBasicsSchema); /reset-password is public and accepts only recovery sessions.
- Email-code sign-in uses signInWithOtp with shouldCreateUser:false (signup needs role, country and consent) and never reveals whether an account exists.

- Admin suggestions read through admin_suggestions() because profiles RLS hides other members' names from table embeds.

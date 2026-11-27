# Cloud accounts, task data, and role dashboards

## Build
- Keep the existing public website and add an email/password account screen with signup and login. Signup collects name, email, optional phone, password, and a required Client/Worker choice. Keep email confirmation enabled and show a check-your-email state after signup.
- Create `profiles`, `tasks`, `submissions`, and `ratings` in Lovable Cloud with the requested fields, defaults, relationships, and row-level access rules. Keep Client/Worker role assignments in a separate protected `user_roles` table rather than storing authorization roles on profile records.
- Add a protected dashboard: Clients can create and view their own tasks under **My Tasks**; Workers can browse open tasks under **Browse Tasks**. Add a visible sign-in entry point and sign-out.
- Generate database types and verify Cloud access rules, app compilation, and the signup/dashboard screens.

## Technical details
- Cloud Auth owns email/password accounts; email confirmation remains on. A signup trigger creates the profile and one Client/Worker role record from the required signup choice.
- RLS limits profile/role reads to the owner, task creation and private task visibility to the owning Client, open task browsing to Workers, and submissions/ratings to the involved users. No public table gets anonymous access.
- The first dashboard pass does not add task claiming, submission, approval, or rating controls; those workflows need additional product rules beyond the requested basic views.

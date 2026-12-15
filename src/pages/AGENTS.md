- Signup requires an ISO country (signupBasicsSchema); /reset-password is public and accepts only recovery sessions.
- Email-link sign-in uses signInWithOtp with shouldCreateUser:false (signup needs role, country and consent), shows only a "check your email" popup (no code box) and never reveals whether an account exists.

- Admin suggestions read through admin_suggestions() because profiles RLS hides other members' names from table embeds.
- Timer-expiry refreshes keep existing task cards mounted and notify once per expiry value; this prevents past-due locked tasks from causing a reload/remount loop.
- Client Expired / Overdue badges count isUnreadOverdueTask; mark_overdue_tasks_read persists owner-checked read timestamps on tasks, preserving history and allowing later overdue periods to alert again.
- Task links use ?task=&panel=messages (optional negotiation= for a worker request); resolve under participant access for either role and preserve the requested panel so notifications open the conversation.
- The Activity tab's worker-interest cards have no Messages button (owner, 15 Dec 2026); conversations open from the task workspace.

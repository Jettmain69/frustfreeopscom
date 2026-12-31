import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { isRestricted, profileEligibility } from "@/lib/payout-country";
import { whopPayoutSetup, workerPayoutSetupComplete } from "@/lib/payouts";
import { ACCOUNT_REFRESH_MS, LIVE_CATCH_UP_MS, PAYOUT_CLEARANCE_MS, PRESENCE_TOUCH_MS } from "@/lib/refresh";
import { needsSecondStep } from "@/lib/two-factor";
import { TwoFactorChallenge } from "@/components/app/TwoFactorChallenge";
import { AccessRevoked } from "@/components/app/AccessRevoked";
import { SessionEnded } from "@/components/app/SessionEnded";
import { AccountDeactivated } from "@/components/app/AccountDeactivated";
import { TermsGate, WelcomeDialog } from "@/components/app/TermsGate";
import { needsTermsAcceptance } from "@/lib/terms";
import { Navigate, useLocation } from "react-router-dom";
import { LIVE_EVENT, eventRings } from "@/hooks/use-live-updates";
import { ringsTouchAccount } from "@/lib/live-rings";
import { teamPathAllowed } from "@/lib/team-access";
import { AuthContext } from "./auth-context";
import type { AppRole, Profile, TeamRole } from "./auth-context";

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [teamRole, setTeamRole] = useState<TeamRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [secondStepPending, setSecondStepPending] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    let active = true;
    let requestId = 0;
    let loadedUserId: string | null | undefined;

    const loadAccount = async (nextUser: User | null) => {
      const currentRequestId = ++requestId;
      if (!active) return;

      // Token refreshes re-emit the same user: keep screens mounted instead of flashing a loader.
      if (nextUser && loadedUserId === nextUser.id) return;
      setUser(nextUser);
      if (!nextUser) {
        loadedUserId = null;
        setProfile(null);
        setRole(null);
        setRoles([]);
        setTeamRole(null);
        setSecondStepPending(false);
        setSessionEnded(false);
        setLoading(false);
        return;
      }

      setLoading(true);
      const fetchAccount = () => Promise.all([
        supabase.from("profiles").select("*").eq("user_id", nextUser.id).maybeSingle(),
        supabase.from("user_roles").select("role, created_at").eq("user_id", nextUser.id).order("created_at"),
        supabase.rpc("current_team_role"),
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      let [profileResult, roleResult, teamResult, levelResult] = await fetchAccount();
      if (profileResult.error || roleResult.error) [profileResult, roleResult, teamResult, levelResult] = await fetchAccount();

      if (!active || currentRequestId !== requestId) return;
      if (!profileResult.error && !roleResult.error) loadedUserId = nextUser.id;
      setSessionEnded(/session has ended/i.test(profileResult.error?.message ?? ""));
      setProfile(profileResult.data);
      const held = (roleResult.data ?? []).map(r => r.role);
      const preferred = profileResult.data?.active_role;
      setRoles(held);
      setRole(preferred && held.includes(preferred) ? preferred : held[0] ?? null);
      setTeamRole(teamResult.error ? null : teamResult.data);
      setSecondStepPending(needsSecondStep(levelResult.data?.currentLevel, levelResult.data?.nextLevel));
      setLoading(false);
      // Each real sign-in session is written once to the member's own sign-in history.
      if (profileResult.data) void supabase.rpc("account_settings", { action: "record_login" }).then(() => undefined, () => undefined);
    };

    // onAuthStateChange fires INITIAL_SESSION from local storage, so no extra network round-trip is needed.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void loadAccount(session?.user ?? null), 0);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user || user.app_metadata.account_kind === "employee") return;
    const touch = () => { if (document.visibilityState === "visible") void supabase.rpc("touch_last_seen").then(() => undefined); };
    touch();
    const timer = window.setInterval(touch, PRESENCE_TOUCH_MS);
    document.addEventListener("visibilitychange", touch);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", touch); };
  }, [user]);

  const reads = useRef(0);
  const cancelReads = useCallback(() => { reads.current++; }, []);
  const invalidate = useCallback(() => {
    cancelReads();
    setProfile(p => p?.paid_work_confirmed_until ? { ...p, paid_work_confirmed_until: 0 } : p);
  }, [cancelReads]);
  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const request = ++reads.current;
    const started = Date.now();
    const { data, error } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
    if (request !== reads.current) return;
    if (error) { invalidate(); return; }
    const confirmed = role === "worker" && data?.payout_account_state === "active" && navigator.onLine &&
      document.visibilityState === "visible" && (await supabase.rpc("worker_payout_verified", { _user_id: user.id })).data === true;
    if (request === reads.current) setProfile(data && { ...data, paid_work_confirmed_until: confirmed ? started + PAYOUT_CLEARANCE_MS : 0 });
  }, [user, role, invalidate]);

  // Private restriction rings and visibility changes invalidate the display before rechecking.
  useEffect(() => {
    if (!user) return;
    let mounted = true;
    let returnedAt = 0;
    const sync = (event: Event) => {
      if (!ringsTouchAccount(eventRings(event))) return;
      const visible = document.visibilityState === "visible";
      // Coming back to the app fires several of these events together; one recheck answers them all.
      if (["focus", "pageshow", "visibilitychange"].includes(event.type)) {
        if (visible && Date.now() - returnedAt < 1_000) return;
        returnedAt = visible ? Date.now() : 0;
      }
      invalidate();
      if (!navigator.onLine || !visible) return;
      void refreshProfile().catch(invalidate);
      void supabase.rpc("current_team_role").then(({ data, error }) => {
        if (mounted) setTeamRole(error ? null : data);
      });
    };
    const events = [LIVE_EVENT, "focus", "online", "offline", "pageshow"];
    events.forEach(name => window.addEventListener(name, sync));
    document.addEventListener("visibilitychange", sync);
    const timer = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") void refreshProfile().catch(invalidate);
    }, role === "worker" ? PAYOUT_CLEARANCE_MS / 2 : ACCOUNT_REFRESH_MS);
    return () => {
      mounted = false;
      cancelReads();
      events.forEach(name => window.removeEventListener(name, sync));
      document.removeEventListener("visibilitychange", sync);
      window.clearInterval(timer);
    };
  }, [user, role, refreshProfile, invalidate, cancelReads]);

  useEffect(() => {
    if (!profile?.paid_work_confirmed_until) return;
    const expires = Math.min(profile.paid_work_confirmed_until, Date.parse(profile.payout_check_started_at ?? "") + ACCOUNT_REFRESH_MS);
    const timer = window.setTimeout(invalidate, Math.max(0, expires - Date.now()));
    return () => window.clearTimeout(timer);
  }, [profile?.paid_work_confirmed_until, profile?.payout_check_started_at, invalidate]);

  // A database refresh must never start another provider check through a render loop.
  const settled = useRef(false);
  useEffect(() => { settled.current = (profile?.payout_account_state !== "checking" && workerPayoutSetupComplete(profile)) || isRestricted(profileEligibility(profile)); }, [profile]);
  const deleted = profile?.payout_account_state === "deleted";
  useEffect(() => {
    if (role !== "worker" || !user?.email || !profile?.whop_account_id || deleted) return;
    let active = true;
    let inFlight = false;
    let next = 0;
    const sync = async (force = true) => {
      if (inFlight || !navigator.onLine || document.visibilityState !== "visible" || (!force && Date.now() < next && settled.current)) return;
      inFlight = true;
      const started = Date.now();
      invalidate();
      try {
        const result = await whopPayoutSetup(user.id, user.email ?? "", "status");
        next = started + (result.verified || isRestricted(result.eligibility) ? ACCOUNT_REFRESH_MS - LIVE_CATCH_UP_MS : LIVE_CATCH_UP_MS);
      } catch { next = 0; }
      finally {
        if (active) await refreshProfile().catch(invalidate);
        inFlight = false;
      }
    };
    void sync();
    // Switching back to the app does not repeat a check that is still current; Whop's own changes arrive as live rings.
    const resume = () => void sync(false);
    const timer = window.setInterval(resume, LIVE_CATCH_UP_MS);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [role, user, profile?.whop_account_id, deleted, refreshProfile, invalidate]);
  // The server adds the role and remembers the choice; a full reload then rebuilds every screen for the new role.
  const switchRole = useCallback(async (next: AppRole) => {
    const { error } = await supabase.rpc("switch_active_role", { _role: next });
    if (error) throw error;
    window.location.assign("/dashboard");
  }, []);
  const effectiveProfile = useMemo(() => profile && role === "worker" ? { ...profile, plan: profile.worker_plan } : profile, [profile, role]);
  const employeeOnly = user?.app_metadata.account_kind === "employee";
  // The same accounts the server treats as team-only (an employee record with no marketplace profile).
  const viewOnly = employeeOnly && !role;
  const value = useMemo(() => ({ user, profile: effectiveProfile, role, roles, teamRole, viewOnly, loading, refreshProfile, switchRole }), [user, effectiveProfile, role, roles, teamRole, viewOnly, loading, refreshProfile, switchRole]);

  // Accounts with 2-step sign-in see only the code prompt until they pass it.
  // A revoked account sees only the notice; the database separately refuses its new tasks, interest, work, messages and withdrawals.
  // An account that has not accepted the terms sees only the terms; the password-reset page stays reachable so a recovery link still works.
  const ready = Boolean(user) && !loading;
  const acceptTerms = async () => { await refreshProfile(); setWelcome(true); };
  const screen = ready && sessionEnded ? <SessionEnded />
    : ready && profile?.access_revoked ? <AccessRevoked banned={Boolean(profile.banned_at)} />
    : ready && secondStepPending ? <TwoFactorChallenge onVerified={() => window.location.reload()} />
    : ready && profile?.deactivated_at && pathname !== "/reset-password" ? <AccountDeactivated since={profile.deactivated_at} onReactivated={refreshProfile} />
    : ready && user?.app_metadata.account_kind === "employee" && !["/reset-password", "/team-login"].includes(pathname) && (!teamRole || !teamPathAllowed(pathname))
      ? <Navigate replace to={teamRole ? "/admin" : "/team-login"} />
    : ready && needsTermsAcceptance(profile) && pathname !== "/reset-password" ? <TermsGate onAccepted={acceptTerms} />
    : <>{children}{user && welcome && <WelcomeDialog role={role} onClose={() => setWelcome(false)} />}</>;
  return <AuthContext.Provider value={value}>{screen}</AuthContext.Provider>;
};

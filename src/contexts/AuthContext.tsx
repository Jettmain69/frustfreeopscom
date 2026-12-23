import { Reactivate } from "@/components/app/MemberPanels";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { whopPayoutSetup, workerPayoutVerified } from "@/lib/payouts";
import { ACCOUNT_REFRESH_MS, APP_WIDE_REFRESH_MS, FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { needsSecondStep } from "@/lib/two-factor";
import { TwoFactorChallenge } from "@/components/app/TwoFactorChallenge";
import { AccessRevoked } from "@/components/app/AccessRevoked";
import { TermsGate, WelcomeDialog } from "@/components/app/TermsGate";
import { needsTermsAcceptance } from "@/lib/terms";
import { useLocation } from "react-router-dom";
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
  const [paused,setPaused]=useState(false);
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
      if (nextUser && loadedUserId === nextUser.id) {setUser(nextUser);return;}
      setUser(nextUser);
      if (!nextUser) {
        setPaused(false);loadedUserId = null;
        setProfile(null);
        setRole(null);
        setRoles([]);
        setTeamRole(null);
        setSecondStepPending(false);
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
      setPaused(profileResult.error?.message==="Account deactivated");
      if(profileResult.error?.code==="28000") {await supabase.auth.signOut({scope:"local"});return;}
      setProfile(profileResult.data);
      const held = (roleResult.data ?? []).map(r => r.role);
      const preferred = profileResult.data?.active_role;
      setRoles(held);
      setRole(preferred && held.includes(preferred) ? preferred : held[0] ?? null);
      setTeamRole(teamResult.error ? null : teamResult.data);
      setSecondStepPending(needsSecondStep(levelResult.data?.currentLevel, levelResult.data?.nextLevel));
      setLoading(false);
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
    if (!user) return;
    const touch = () => { if (document.visibilityState === "visible") void supabase.rpc("touch_last_seen").then(() => undefined); };
    touch();
    const timer = window.setInterval(touch, APP_WIDE_REFRESH_MS);
    document.addEventListener("visibilitychange", touch);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", touch); };
  }, [user]);

  const refreshProfile = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle();
    if (!error) setProfile(data);
    else if (error.message==="Account deactivated") setPaused(true);
    else if (error.code==="28000") await supabase.auth.signOut({scope:"local"});
  }, [user]);
  useEffect(()=>{
    if(!user||paused||secondStepPending)return;
    const sync=()=>{if(document.visibilityState==="visible")void refreshProfile()};
    const timer=window.setInterval(sync,ACCOUNT_REFRESH_MS);
    window.addEventListener("focus",sync);
    return ()=>{window.clearInterval(timer);window.removeEventListener("focus",sync)};
  },[user,refreshProfile,paused,secondStepPending]);
  const payoutVerified = workerPayoutVerified(profile);
  useEffect(() => {
    if (role !== "worker" || !user?.email || !profile?.whop_account_id) return;
    let active = true;
    let inFlight = false;
    const sync = async () => {
      if (inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        await whopPayoutSetup(user.id, user.email ?? "", "status");
        if (active) await refreshProfile();
      } catch { /* Keep the last server-confirmed status; onboarding exposes retry errors. */ }
      finally { inFlight = false; }
    };
    void sync();
    // While payout setup is pending the status is checked every minute; once confirmed it rarely changes.
    const timer = window.setInterval(() => void sync(), payoutVerified ? ACCOUNT_REFRESH_MS : FALLBACK_REFRESH_MS);
    window.addEventListener("focus", sync);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("focus", sync); };
  }, [role, user, profile?.whop_account_id, payoutVerified, refreshProfile]);
  // The server adds the role and remembers the choice; a full reload then rebuilds every screen for the new role.
  const switchRole = useCallback(async (next: AppRole) => {
    const { error } = await supabase.rpc("switch_active_role", { _role: next });
    if (error) throw error;
    window.location.assign("/dashboard");
  }, []);
  const value = useMemo(() => ({ user, profile:role==="worker"&&profile?.plan==="pro"?{...profile,plan:"free"}:profile, role, roles, teamRole, loading, refreshProfile, switchRole }), [user, profile, role, roles, teamRole, loading, refreshProfile, switchRole]);

  // Accounts with 2-step sign-in see only the code prompt until they pass it.
  // A revoked account sees only the notice; the database separately refuses its new tasks, interest, work, messages and withdrawals.
  // An account that has not accepted the terms sees only the terms; the password-reset page stays reachable so a recovery link still works.
  const ready = Boolean(user) && !loading;
  const acceptTerms = async () => { await refreshProfile(); setWelcome(true); };
  const screen = ready && profile?.access_revoked ? <AccessRevoked banned={Boolean(profile.banned_at)} />
    : ready && secondStepPending ? <TwoFactorChallenge onVerified={() => window.location.reload()} />
    : ready && paused ? <Reactivate/>
    : ready && needsTermsAcceptance(profile) && pathname !== "/reset-password" ? <TermsGate onAccepted={acceptTerms} />
    : <>{children}{user && welcome && <WelcomeDialog role={role} onClose={() => setWelcome(false)} />}</>;
  return <AuthContext.Provider value={value}>{screen}</AuthContext.Provider>;
};

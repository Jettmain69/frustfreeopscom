import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { AuthContext } from "./auth-context";
import type { AppRole, Profile } from "./auth-context";

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let requestId = 0;

    const loadAccount = async (nextUser: User | null) => {
      const currentRequestId = ++requestId;
      if (!active) return;

      setUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setRole(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      const [profileResult, roleResult] = await Promise.all([
        supabase.from("profiles").select("*").eq("user_id", nextUser.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", nextUser.id).maybeSingle(),
      ]);

      if (!active || currentRequestId !== requestId) return;
      setProfile(profileResult.data);
      setRole(roleResult.data?.role ?? null);
      setLoading(false);
    };

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      window.setTimeout(() => void loadAccount(session?.user ?? null), 0);
    });

    void supabase.auth.getUser().then(({ data, error }) => {
      void loadAccount(error ? null : data.user);
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(() => ({ user, profile, role, loading }), [user, profile, role, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
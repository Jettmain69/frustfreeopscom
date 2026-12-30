import { createContext, useContext } from "react";
import type { User } from "@supabase/supabase-js";
import type { Enums, Tables } from "@/integrations/supabase/types";

export type AppRole = Enums<"app_role">;
export type Profile = Tables<"profiles"> & { paid_work_confirmed_until?: number };
export type TeamRole = Enums<"team_role">;

type AuthContextValue = {
  user: User | null;
  profile: Profile | null;
  /** The role the account is currently using. */
  role: AppRole | null;
  /** Every role the account holds. */
  roles: AppRole[];
  switchRole: (next: AppRole) => Promise<void>;
  teamRole: TeamRole | null;
  /** A team-only account (no Client or Worker role): it browses marketplace sections but cannot change them. */
  viewOnly: boolean;
  loading: boolean;
  refreshProfile: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
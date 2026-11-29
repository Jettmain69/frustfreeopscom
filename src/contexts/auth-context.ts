import { createContext, useContext } from "react";
import type { User } from "@supabase/supabase-js";
import type { Enums, Tables } from "@/integrations/supabase/types";

export type AppRole = Enums<"app_role">;
export type Profile = Tables<"profiles">;
export type TeamRole = Enums<"team_role">;

type AuthContextValue = {
  user: User | null;
  profile: Profile | null;
  role: AppRole | null;
  teamRole: TeamRole | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
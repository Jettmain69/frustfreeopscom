import { professionalWording } from "@/lib/member-wording";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { avatarFileError, avatarPath, initials } from "@/lib/avatar";
import { cn } from "@/lib/utils";

const BUCKET = "profile-avatars";

/**
 * Members can read only their own picture file. Anyone else's picture comes from the
 * avatar-links function, which signs links only for pictures currently set on a profile.
 */
const useAvatarUrl = (path?: string | null) => {
  const { user } = useAuth();
  const own = !!path && !!user && path.startsWith(`${user.id}/`);
  return useQuery({
    queryKey: ["avatar-url", path, own], enabled: !!path && !!user, staleTime: 45 * 60 * 1000, gcTime: 50 * 60 * 1000, retry: 1,
    queryFn: async () => {
      if (own) {
        const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path as string, 3600);
        if (error) throw error;
        return data.signedUrl;
      }
      const { data, error } = await supabase.functions.invoke("avatar-links", { body: { paths: [path] } });
      if (error) throw error;
      return ((data as { links?: Record<string, string> })?.links?.[path as string]) ?? null;
    },
  });
};

/** A member's picture, or their initials when none is set. */
export function UserAvatar({ name, path, className, fallbackClassName }: { name?: string | null; path?: string | null; className?: string; fallbackClassName?: string }) {
  const { data } = useAvatarUrl(path);
  return <Avatar className={className}>
    {data && <AvatarImage src={data} alt={`${name ?? "Member"} profile picture`} className="object-cover" />}
    <AvatarFallback className={cn("bg-primary text-primary-foreground", fallbackClassName)}>{initials(name)}</AvatarFallback>
  </Avatar>;
}

/** Lets the signed-in member add, replace or remove their own profile picture. */
export function AvatarUpload({ className }: { className?: string }) {
  const { user, profile, refreshProfile } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!user || !profile) return null;
  const previous = profile.avatar_url;

  const save = async (path: string | null) => {
    const { error: err } = await supabase.rpc("set_profile_avatar", { _path: path as string });
    if (err) throw err;
    if (previous && previous !== path) await supabase.storage.from(BUCKET).remove([previous]);
    await refreshProfile();
  };
  const upload = async (file?: File) => {
    if (!file) return;
    const problem = avatarFileError(file);
    if (problem) { setError(problem); return; }
    setBusy(true); setError("");
    try {
      const path = avatarPath(user.id, file.type, Date.now());
      const { error: err } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, cacheControl: "3600" });
      if (err) throw err;
      await save(path);
    } catch { setError("Your picture could not be saved. Please try again."); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const remove = async () => {
    setBusy(true); setError("");
    try { await save(null); } catch { setError("Your picture could not be removed. Please try again."); } finally { setBusy(false); }
  };

  return <div className={cn("flex flex-wrap items-center gap-4", className)}>
    <UserAvatar name={profile.name} path={previous} className="h-20 w-20" fallbackClassName="text-xl" />
    <div className="min-w-0 space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}><Camera />{busy ? "Saving…" : previous ? "Change picture" : "Upload picture"}</Button>
        {previous && <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void remove()}><Trash2 />Remove</Button>}
      </div>
      <p className="text-xs text-muted-foreground">PNG, JPG or WebP, up to 2 MB.</p>
      {error && <p role="alert" className="text-sm text-destructive">{professionalWording(error)}</p>}
    </div>
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Profile picture file" onChange={e => void upload(e.target.files?.[0])} />
  </div>;
}

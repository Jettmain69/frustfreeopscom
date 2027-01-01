import { Link } from "react-router-dom";
import { BadgeCheck, CircleAlert, LifeBuoy, Repeat, Settings } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { memberRoleLabel } from "@/lib/member-wording";
import { AvatarUpload } from "@/components/app/UserAvatar";
import { useRoleSwitch } from "@/components/app/use-role-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TrackRecord } from "@/components/app/TrackRecord";
import { ClientCompletionTracker, WorkerCompletionTracker } from "@/components/app/ProfileCompletion";

const countryName = (code?: string | null) => { if (!code) return null; try { return new Intl.DisplayNames(undefined, { type: "region" }).of(code) ?? code; } catch { return code; } };
const Row = ({ label, value }: { label: string; value?: string | null }) => value ? <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right font-medium">{value}</dd></div> : null;

/** Personal profile details shown as a popup from the account menu. */
export function ProfileDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { profile, role, teamRole } = useAuth();
  const roleSwitch = useRoleSwitch();
  if (!profile) return null;
  const verified = profile.whop_verification_status === "approved" || profile.identity_verification_status === "verified";
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader className="items-center text-center sm:text-center">
        <AvatarUpload className="justify-center text-left" />
        <DialogTitle className="pt-2">{profile.name}</DialogTitle>
        <DialogDescription>{profile.email}</DialogDescription>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Badge variant="outline" className="capitalize">{teamRole ? `Admin${role ? ` · ${memberRoleLabel(role)}` : ""}` : memberRoleLabel(role)}</Badge>
          {(role !== "worker" || profile.plan === "pro") && <Badge variant={profile.plan === "pro" ? "default" : "outline"}>{profile.plan === "pro" ? "Pro plan" : "Free plan"}</Badge>}
          {role === "worker" && <Badge variant="outline">{verified ? <BadgeCheck className="mr-1 h-3.5 w-3.5 text-primary" /> : <CircleAlert className="mr-1 h-3.5 w-3.5" />}{verified ? "Verified" : "Not verified"}</Badge>}
        </div>
      </DialogHeader>
      <dl className="divide-y divide-border border-y border-border">
        <Row label="Country" value={countryName(profile.country)} />
        <Row label="Member since" value={new Date(profile.created_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })} />
        {role === "client" && <Row label="Business" value={profile.business_name} />}
        {role === "client" && <Row label="Industry" value={profile.industry} />}
        {role === "client" && <Row label="Business description" value={profile.business_description} />}
        {role === "client" && <Row label="Typical outsourcing requirements" value={profile.typical_needs} />}
        {role === "worker" && <Row label="Experience" value={profile.years_experience != null ? `${profile.years_experience} year${profile.years_experience === 1 ? "" : "s"}` : null} />}
        {role === "worker" && <Row label="Portfolio" value={profile.portfolio_url} />}
      </dl>
      {role === "client" && <ClientCompletionTracker profile={profile} editTo="/settings#client-profile" onNavigate={() => onOpenChange(false)} />}
      {role === "worker" && <WorkerCompletionTracker profile={profile} />}
      {role === "worker" && profile.bio && <div><h3 className="text-sm font-semibold">About</h3><p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{profile.bio}</p></div>}
      {role === "worker" && profile.skills?.length > 0 && <div><h3 className="text-sm font-semibold">Skills</h3><div className="mt-2 flex flex-wrap gap-2">{profile.skills.map(s => <Badge key={s} variant="secondary">{s}</Badge>)}</div></div>}
      {open && <div className="[&>section]:mt-0 [&>section]:border-b-0"><TrackRecord /></div>}
      <div className="grid gap-2 sm:grid-cols-3">
        <Button asChild variant="outline" onClick={() => onOpenChange(false)}><Link to="/settings"><Settings />Edit in Settings</Link></Button>
        <Button asChild variant="outline" onClick={() => onOpenChange(false)}><Link to="/support"><LifeBuoy />Support</Link></Button>
        {roleSwitch.role && <Button type="button" variant="outline" disabled={roleSwitch.busy} onClick={() => void roleSwitch.run().then(() => onOpenChange(false))}><Repeat />{roleSwitch.busy ? "Switching…" : roleSwitch.label}</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}

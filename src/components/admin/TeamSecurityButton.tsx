import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { TwoFactorSettings } from "@/components/app/TwoFactorSettings";

// Team-only accounts have no marketplace Settings page, so 2-step sign-in is managed from the team bar.
export function TeamSecurityButton() {
  return <Dialog>
    <DialogTrigger asChild><Button variant="outline"><ShieldCheck />Sign-in security</Button></DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-auto">
      <DialogTitle>Sign-in security</DialogTitle>
      <DialogDescription>Protect your team account with a second step at sign-in.</DialogDescription>
      <div className="[&>section]:mt-0 [&>section]:border-0 [&>section]:py-0"><TwoFactorSettings /></div>
    </DialogContent>
  </Dialog>;
}

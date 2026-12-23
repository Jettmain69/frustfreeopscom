import { useState } from "react";
import { Ban, LoaderCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/auth-context";
import { callSettings } from "@/lib/account-settings";

/** Blocks another member after a confirmation. The server stops new contact both ways; shared projects keep working. Unblock from Settings → Privacy & Visibility. */
export function BlockUserButton({ userId, name, onBlocked }: { userId: string; name?: string; onBlocked?: () => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!user || user.id === userId) return null;
  const block = async () => {
    setBusy(true);
    try {
      await callSettings("block", { user_id: userId });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["account-settings"] }), queryClient.invalidateQueries({ queryKey: ["open-task-board"] })]);
      toast({ title: `${name ?? "Member"} blocked`, description: "Unblock them any time in Settings → Privacy & Visibility." });
      setOpen(false); onBlocked?.();
    } catch (e) { toast({ title: "Could not block this member", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" }); }
    setBusy(false);
  };
  return <>
    <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setOpen(true)}><Ban className="h-4 w-4" aria-hidden="true" />Block</Button>
    <AlertDialog open={open} onOpenChange={o => { if (!o && !busy) setOpen(false); }}>
      <AlertDialogContent className="workspace-theme"><AlertDialogHeader><AlertDialogTitle>Block {name ?? "this member"}?</AlertDialogTitle><AlertDialogDescription>Neither of you will find the other in lists or be able to start new interest, applications or quotation messages. Projects, disputes and payments you already share keep working.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={e => { e.preventDefault(); void block(); }}>{busy && <LoaderCircle className="animate-spin" aria-hidden="true" />}Block</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
    </AlertDialog>
  </>;
}

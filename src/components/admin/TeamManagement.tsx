import { useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { TEAM_ROLES, teamRoleLabel, type TeamRole } from "@/lib/admin-users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { invitationLabel, invitationFailureDetail, teamCan } from "@/lib/team-access";

type Employee = {
  id: string; email: string; full_name: string; department: string | null;
  status: string; assignment: TeamRole; linked: boolean; last_login: string | null; invited_at: string | null;
  user_id: string | null; invitation_result: string | null; invitation_detail: string | null; invitation_attempt_at: string | null;
};
const field = "block w-full rounded-md border bg-background p-2 text-sm capitalize";
const date = (s: string | null) => s ? new Date(s).toLocaleString() : "Never";
const roles = TEAM_ROLES.map(r => <option key={r} value={r}>{teamRoleLabel(r)}</option>);

function EmployeeAudit({ employee }: { employee: Employee }) {
  const [page, setPage] = useState(0);
  type Entry = { id: number; occurred_at: string; system_event: boolean; previous_status: string | null; status: string; assignment: string; invitation_result: string | null; invitation_detail: string | null; identity_provisioned: boolean };
  const audit = useQuery({ queryKey: ['employee-audit', employee.id, page], queryFn: async () => {
    const { data, error } = await supabase.rpc('admin_employee_activity', { _employee: employee.id, _page: page });
    if (error) throw error;
    return data as unknown as { total: number; entries: Entry[] };
  }});
  if (audit.isPending) return <p role="status">Loading employee history…</p>;
  if (audit.error) return <p role="alert">Employee history could not be loaded. <Button variant="outline" onClick={() => void audit.refetch()}>Retry</Button></p>;
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">{audit.data.total} recorded changes. Invitation requests do not confirm delivery.</p>
    {!audit.data.entries.length && <p>No employee history yet.</p>}
    {audit.data.entries.map(entry => <article key={entry.id} className="space-y-1 border-b pb-3 text-sm">
      <p className="font-medium">{date(entry.occurred_at)} · {entry.system_event ? 'System update' : 'Team update'}</p>
      <p>{entry.previous_status ?? 'New record'} → {entry.status} · {teamRoleLabel(entry.assignment)}</p>
      {entry.invitation_result && <p>{invitationLabel(entry.invitation_result, entry.identity_provisioned)}</p>}
      {invitationFailureDetail(entry.invitation_detail) && <p className="text-destructive">{invitationFailureDetail(entry.invitation_detail)}</p>}
    </article>)}
    {audit.data.total > 25 && <div className="flex justify-between"><Button variant="outline" disabled={!page} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 25 >= audit.data.total} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
  </div>;
}

export function TeamManagement() {
  const [working, setWorking] = useState(false);
  const inFlight = useRef(false);
  const [message, setMessage] = useState("");
  const [query, search] = useState("");
  const [role, filter] = useState("");
  const [status, select] = useState("");
  const [editing, edit] = useState<Employee | "new" | null>(null);
  const [audit, viewAudit] = useState<Employee | null>(null);
  const person = editing && editing !== "new" ? editing : null;
  const list = useQuery({ queryKey: ['team-employees'], queryFn: async () => {
    const { data, error } = await supabase.rpc("manage_employee", {op:"list"});
    if (error) throw error;
    return data as unknown as Employee[];
  }});
  const rows = list.data ?? [];
  const busy = working || list.isFetching;

  async function run(op: string, payload: Record<string,string>, send = false) {
    if (inFlight.current || busy) return;
    if (!window.confirm(op === "link" ? "Give this existing marketplace identity team access and keep its marketplace history?" :
      "Confirm " + op + " for " + payload.email + (payload.assignment ? " as " + teamRoleLabel(payload.assignment as TeamRole) : "") + "?")) return;
    inFlight.current = true;
    setWorking(true);
    setMessage("");
    try {
      let id = payload.id;
      if (op !== "invite") {
        const {data, error} = await supabase.rpc("manage_employee", {op, payload});
        if (error) throw new Error(error.message);
        id = (data as unknown as Employee).id;
      }
      edit(null);
      if (op === "invite" || send) {
        const {data, error} = await supabase.functions.invoke("invite-employee", {body:{id}});
        if (error) {
          let reason = "Invitation not confirmed. Refresh the record and review the failure code before retrying.";
          if (error instanceof FunctionsHttpError) {
            const body = await error.context.json().catch(() => null);
            // Only render our known public messages, never arbitrary upstream content.
            if (body?.outcome === 'failed') reason = "Invitation failed. Review the sanitised failure code before retrying.";
            if (body?.outcome === 'unconfirmed') reason = "Invitation outcome is unconfirmed. Refresh before retrying.";
          }
          throw new Error(reason);
        }
        if (data?.outcome !== 'accepted') throw new Error("Invitation outcome is unconfirmed. Refresh before retrying.");
      }
      setMessage(send || op === "invite" ? "Password-setup request accepted. Email delivery is not confirmed." : "Team changes saved.");
    } catch (err) { setMessage(err instanceof Error ? err.message : "Request failed. Try again."); }
    finally { await list.refetch(); inFlight.current = false; setWorking(false); }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const action = person ? "edit" : String(form.get("action"));
    void run(action === "send" ? "add" : action, {
      id: person?.id ?? "", full_name:String(form.get("name")), email: String(form.get("email")),
      department:String(form.get("department")), assignment:String(form.get("role"))
    }, action === "send");
  }
  return <section className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Team Management</h2>
      <Button disabled={busy} onClick={() => {setMessage(""); edit("new");}}>Add Employee</Button></div>
    <div className="grid gap-3 md:grid-cols-3">
      <Input aria-label="Search employees" placeholder="Search name or email" value={query} onChange={e => search(e.target.value)} />
      <select aria-label="Team role" className={field} onChange={e => filter(e.target.value)}><option value="">All roles</option>{roles}</select>
      <select aria-label="Account status" className={field} onChange={e => select(e.target.value)}><option value="">All statuses</option>
        {["active","pending","suspended","removed","revoked"].map(s => <option key={s}>{s}</option>)}</select>
    </div>
    <p role="status">{busy ? "Loading team…" : message}</p>
    {list.error && <p role="alert">Team records could not be loaded. <Button variant="outline" onClick={() => void list.refetch()}>Retry</Button></p>}
    {rows.filter(r => (!role || role === r.assignment) && (!status || status === r.status) &&
      (r.email+" "+r.full_name).toLowerCase().includes(query.trim().toLowerCase())).map(r => {
      const action = (op:string,label:string) => <Button disabled={busy} variant="outline" size="sm" onClick={() => void run(op,{id:r.id,email:r.email})}>{label}</Button>;
      return <article className="space-y-2 break-words border-b pb-5" key={r.id}>
        <h3 className="font-semibold">{r.full_name} · {teamRoleLabel(r.assignment)} · {r.status}</h3>
        <p className="text-sm">{r.email} · {r.department || "No department"} · {r.linked ? "Linked marketplace account" : "Employee"}</p>
        <p className="text-xs text-muted-foreground">Last sign-in {date(r.last_login)} · Recorded invitation timestamp {date(r.invited_at)} (not proof of delivery)</p>
        {r.status === 'pending' && <p className="text-sm">{invitationLabel(r.invitation_result, !!r.user_id)}</p>}
        {r.invitation_attempt_at && <p className="text-xs text-muted-foreground">Last attempt {date(r.invitation_attempt_at)}</p>}
        {invitationFailureDetail(r.invitation_detail) && <p className="text-sm text-destructive">{invitationFailureDetail(r.invitation_detail)}</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} size="sm" variant="outline" onClick={() => viewAudit(r)}>View audit log</Button>
          {["pending","active","suspended"].includes(r.status) && <Button size="sm" disabled={busy} onClick={() => {setMessage(""); edit(r);}}>Edit details</Button>}
          {r.status === "pending" && <>{action("invite",['failed','unconfirmed'].includes(r.invitation_result ?? '') ? 'Retry invitation' : r.invitation_result === 'accepted' ? "Resend invitation" : "Invite Employee")}{action("revoke","Revoke invitation")}</>}
          {r.status === "revoked" && !r.linked && action("restore","Restore invitation")}
          {r.status === "active" && action("suspend","Suspend")}
          {r.status === "suspended" && action("reactivate","Reactivate")}
          {["active","suspended"].includes(r.status) && action("remove","Remove access")}
        </div>
      </article>;
    })}
    <Dialog open={!!editing} onOpenChange={open => {if (!open && !busy) edit(null);}}>
      <DialogContent className="max-h-[90vh] overflow-auto"><DialogTitle>{person ? "Edit employee" : "Add Employee"}</DialogTitle>
        <DialogDescription>{person ? person.status : "New accounts remain pending until password setup."}</DialogDescription>
        <form onSubmit={save} className="grid gap-4 text-sm">
          <label>Full name<Input name="name" maxLength={150} required defaultValue={person?.full_name}/></label>
          <label>Company email<Input name="email" type="email" required readOnly={!!person} defaultValue={person?.email}/></label>
          <label>Department<Input name="department" maxLength={120} defaultValue={person?.department ?? ""}/></label>
          <label>Employee role<select className={field} name="role" defaultValue={person?.assignment ?? "support"}>{roles}</select></label>
          <p className="text-xs text-muted-foreground">Permissions follow the chosen role and are enforced by the server. {person && `Current access: ${['directory','reports','support','messages','tasks','waitlist','activity','disputes','founding','payouts','finance'].filter(operation => teamCan(person.assignment, operation)).join(', ') || 'No administrative operations'}.${teamCan(person.assignment, 'support_read') ? ' Every team role can also read Support, the Suggestion Box and member conversations, and browse the marketplace sections view-only.' : ''}`}</p>
          {!person && <label>Account status and invitation<select className={field} name="action">
            <option value="send">Pending · Send invitation email</option><option value="add">Pending · Invite later</option>
            <option value="link">Active · Link existing marketplace account</option></select></label>}
          <p role="alert">{message}</p><Button disabled={busy}>Save employee</Button>
        </form>
      </DialogContent>
    </Dialog>
    <Dialog open={!!audit} onOpenChange={open => { if (!open) viewAudit(null); }}><DialogContent className="max-h-[90vh] overflow-auto"><DialogTitle>Employee audit log</DialogTitle><DialogDescription>{audit?.full_name} · invitation and access history</DialogDescription>{audit && <EmployeeAudit key={audit.id} employee={audit} />}</DialogContent></Dialog>
  </section>;
}

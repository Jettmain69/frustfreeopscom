import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { TEAM_ROLES, teamRoleLabel, type TeamRole } from "@/lib/admin-users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

type Employee = {
  id: string; email: string; full_name: string; department: string | null;
  status: string; assignment: TeamRole; linked: boolean; last_login: string | null; invited_at: string | null;
};
const field = "block w-full rounded-md border bg-background p-2 text-sm capitalize";
const date = (s: string | null) => s ? new Date(s).toLocaleString() : "Never";
const roles = TEAM_ROLES.map(r => <option key={r} value={r}>{teamRoleLabel(r)}</option>);

export function TeamManagement() {
  const [rows, setRows] = useState<Employee[]>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [query, search] = useState("");
  const [role, filter] = useState("");
  const [status, select] = useState("");
  const [editing, edit] = useState<Employee | "new" | null>(null);
  const person = editing && editing !== "new" ? editing : null;
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc("manage_employee", {op:"list"});
    if (error) setMessage(error.message);
    else setRows(data as unknown as Employee[]);
    setBusy(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(op: string, payload: Record<string,string>, send = false) {
    if (!window.confirm(op === "link" ? "Give this existing marketplace identity team access and keep its marketplace history?" :
      "Confirm " + op + " for " + payload.email + (payload.assignment ? " as " + teamRoleLabel(payload.assignment as TeamRole) : "") + "?")) return;
    setBusy(true);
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
        const {error} = await supabase.functions.invoke("invite-employee", {body:{id}});
        if (error) throw new Error("Invitation not confirmed. Check the pending record and retry.");
      }
      setMessage(send || op === "invite" ? "Invitation sent." : "Team changes saved.");
    } catch (err) { setMessage(err instanceof Error ? err.message : "Request failed. Try again."); }
    finally { await load(); }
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
    {rows.filter(r => (!role || role === r.assignment) && (!status || status === r.status) &&
      (r.email+" "+r.full_name).toLowerCase().includes(query.trim().toLowerCase())).map(r => {
      const action = (op:string,label:string) => <Button disabled={busy} variant="outline" size="sm" onClick={() => void run(op,{id:r.id,email:r.email})}>{label}</Button>;
      return <article className="space-y-2 break-words border-b pb-5" key={r.id}>
        <h3 className="font-semibold">{r.full_name} · {teamRoleLabel(r.assignment)} · {r.status}</h3>
        <p className="text-sm">{r.email} · {r.department || "No department"} · {r.linked ? "Linked marketplace account" : "Employee"}</p>
        <p className="text-xs text-muted-foreground">Last sign-in {date(r.last_login)} · Invitation requested {date(r.invited_at)}</p>
        <div className="flex flex-wrap gap-2">
          {["pending","active","suspended"].includes(r.status) && <Button size="sm" disabled={busy} onClick={() => {setMessage(""); edit(r);}}>Edit details</Button>}
          {r.status === "pending" && <>{action("invite",r.invited_at ? "Resend invitation" : "Invite Employee")}{action("revoke","Revoke invitation")}</>}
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
          {!person && <label>Account status and invitation<select className={field} name="action">
            <option value="send">Pending · Send invitation email</option><option value="add">Pending · Invite later</option>
            <option value="link">Active · Link existing marketplace account</option></select></label>}
          <p role="alert">{message}</p><Button disabled={busy}>Save employee</Button>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}

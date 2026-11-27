import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { CalendarDays, ClipboardList, LoaderCircle, LogOut, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import logoFull from "@/assets/logo-full.svg";

type Task = Tables<"tasks">;

const emptyTaskForm = { title: "", description: "", category: "", price: "", deadline: "" };

const formatDate = (value: string | null) => {
  if (!value) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
};

const formatStatus = (value: Task["status"]) => value.charAt(0).toUpperCase() + value.slice(1);

const Dashboard = () => {
  const { user, profile, role, loading: authLoading } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyTaskForm);
  const [formError, setFormError] = useState("");
  const [savingTask, setSavingTask] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!user || !role) return;
    setTasksLoading(true);
    setTasksError("");

    const query = role === "client"
      ? supabase.from("tasks").select("*").eq("client_id", user.id)
      : supabase.from("tasks").select("*").eq("status", "open");
    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) {
      setTasksError("Tasks could not be loaded. Please try again.");
      setTasks([]);
    } else {
      setTasks(data ?? []);
    }
    setTasksLoading(false);
  }, [user, role]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  if (authLoading) {
    return (
      <main className="workspace-theme flex min-h-screen items-center justify-center bg-background text-foreground">
        <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading workspace" />
      </main>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  const handleSignOut = async () => {
    setSigningOut(true);
    await supabase.auth.signOut();
    setSigningOut(false);
  };

  const handleCreateTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || role !== "client") return;
    setFormError("");
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      setFormError("Enter a valid non-negative price.");
      return;
    }

    setSavingTask(true);
    const { error } = await supabase.from("tasks").insert({
      client_id: user.id,
      title: form.title.trim(),
      description: form.description.trim(),
      category: form.category.trim(),
      price,
      deadline: form.deadline ? new Date(`${form.deadline}T12:00:00`).toISOString() : null,
    });
    setSavingTask(false);

    if (error) {
      setFormError("Your task could not be posted. Check the details and try again.");
      return;
    }

    setForm(emptyTaskForm);
    setCreateOpen(false);
    await loadTasks();
  };

  if (!profile || !role) {
    return (
      <main className="workspace-theme flex min-h-screen items-center justify-center bg-background px-6 text-foreground">
        <div className="max-w-lg space-y-4 text-center">
          <h1 className="text-2xl">Your workspace is not ready yet</h1>
          <p className="text-muted-foreground">We couldn’t load your account details. Sign out and try again.</p>
          <Button onClick={handleSignOut} disabled={signingOut}>{signingOut ? "Signing out…" : "Sign out"}</Button>
        </div>
      </main>
    );
  }

  const isClient = role === "client";

  return (
    <main className="workspace-theme min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-background/95">
        <div className="container flex min-h-16 items-center justify-between gap-4 px-6 py-3">
          <Link to="/" aria-label="FrustFreeOps home" className="flex shrink-0 items-center">
            <img src={logoFull} alt="FrustFreeOps" className="h-7 brightness-0 invert" />
          </Link>
          <div className="flex min-w-0 items-center gap-4">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="truncate text-sm font-medium">{profile.name}</p>
              <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
            </div>
            <Button variant="outline" size="sm" onClick={handleSignOut} disabled={signingOut}>
              {signingOut ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <LogOut aria-hidden="true" />}
              <span className="hidden sm:inline">Sign out</span>
              <span className="sr-only sm:hidden">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      <section className="container px-6 pb-16 pt-10 sm:pt-14">
        <div className="flex flex-col justify-between gap-6 border-b border-border pb-7 sm:flex-row sm:items-end">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase text-primary">{isClient ? "Client workspace" : "Worker workspace"}</p>
            <h1 className="text-3xl sm:text-4xl">{isClient ? "My Tasks" : "Browse Tasks"}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              {isClient ? "Keep your posted work and deadlines together." : "Explore open tasks posted by clients."}
            </p>
          </div>
          {isClient && (
            <Button onClick={() => { setFormError(""); setCreateOpen(true); }}>
              <Plus aria-hidden="true" /> Post a task
            </Button>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            {tasksLoading ? "Loading tasks…" : `${tasks.length} ${tasks.length === 1 ? "task" : "tasks"}`}
          </p>
          {!isClient && <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />}
        </div>

        {tasksError && (
          <Alert variant="destructive" className="mt-5">
            <AlertDescription>{tasksError}</AlertDescription>
          </Alert>
        )}

        {tasksLoading ? (
          <div className="flex min-h-56 items-center justify-center border-y border-border text-muted-foreground">
            <LoaderCircle className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" /> Loading tasks
          </div>
        ) : tasks.length ? (
          <div className="mt-4 divide-y divide-border border-y border-border">
            {tasks.map((task) => (
              <article key={task.id} className="grid gap-4 py-6 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-lg font-semibold">{task.title}</h2>
                    <Badge variant={task.status === "open" ? "default" : "secondary"}>{formatStatus(task.status)}</Badge>
                    <Badge variant="outline">{task.category}</Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{task.description}</p>
                  <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {task.deadline ? `Due ${formatDate(task.deadline)}` : `Posted ${formatDate(task.created_at)}`}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs uppercase text-muted-foreground">Price</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">{task.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center border-y border-border py-12 text-center">
            {isClient ? <ClipboardList className="mb-4 h-8 w-8 text-primary" aria-hidden="true" /> : <Search className="mb-4 h-8 w-8 text-primary" aria-hidden="true" />}
            <h2 className="text-lg font-semibold">{isClient ? "No tasks posted yet" : "No open tasks right now"}</h2>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              {isClient ? "Post your first task to see it here." : "New open tasks will appear here as clients post them."}
            </p>
            {isClient && <Button className="mt-5" onClick={() => setCreateOpen(true)}><Plus aria-hidden="true" /> Post a task</Button>}
          </div>
        )}
      </section>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Post a task</DialogTitle>
            <DialogDescription>Share what needs to get done and set a price.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-4">
            {formError && <Alert variant="destructive"><AlertDescription>{formError}</AlertDescription></Alert>}
            <div className="space-y-2">
              <Label htmlFor="task-title">Task title</Label>
              <Input id="task-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required maxLength={140} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-description">Description</Label>
              <Textarea id="task-description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required rows={4} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="task-category">Category</Label>
                <Input id="task-category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} required maxLength={80} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="task-price">Price</Label>
                <Input id="task-price" type="number" min="0" step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-deadline">Deadline <span className="text-muted-foreground">(optional)</span></Label>
              <Input id="task-deadline" type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={savingTask}>Cancel</Button>
              <Button type="submit" disabled={savingTask}>
                {savingTask && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {savingTask ? "Posting…" : "Post task"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default Dashboard;
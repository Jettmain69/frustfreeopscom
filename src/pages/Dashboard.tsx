import { professionalWording } from "@/lib/member-wording";
import { HourlyItems, HourlyWorkspace } from "@/components/tasks/HourlyWorkspace";
import { useProjectAgreements } from "@/hooks/use-project-agreements";
import { agreementHref, connectingReturn, taskShortcut } from "@/lib/connecting/navigation";
import { useConnectingFlags } from "@/hooks/use-connecting";
import { Applicants, HiringBadges, MyApplications } from "@/components/tasks/FixedHiring";
import { useMyProjects } from "@/hooks/use-fixed-hiring";
import { bookingPage, requiresSelection } from "@/lib/fixed-hiring";
import { fixedHiringRpc } from "@/lib/fixed-hiring-rpc";
import { FALLBACK_REFRESH_MS } from "@/lib/refresh";
import { ClientTools } from "@/components/client-tools/ClientTools";
import { TaskTemplates } from "@/components/client-tools/TaskTemplates";
import { RecurringTasks } from "@/components/client-tools/RecurringTasks";
import { TaskDrafts } from "@/components/client-tools/TaskDrafts";
import { SpendingInsights } from "@/components/client-tools/SpendingInsights";
import { ActivityCentre } from "@/components/client-tools/ActivityCentre";
import { PreferredWorkers } from "@/components/client-tools/PreferredWorkers";
import { SaveTemplateDialog } from "@/components/client-tools/SaveTemplateDialog";
import { SavedTemplatePicker } from "@/components/client-tools/SavedTemplatePicker";
import { ProToolLocked } from "@/components/client-tools/ToolShared";
import { WorkerProfileSummary } from "@/components/app/WorkerProfileSummary";
import { isClientTool, toolNames, type TaskConfiguration } from "@/lib/client-tools";
import { TaskPublicPlan } from "@/components/milestones/TaskPublicPlan";
import { PostExpiryCountdown } from "@/components/tasks/PostExpiryCountdown";
import { postExpiresAt, isUnreadOverdueTask } from "@/lib/tasks";
import { LIVE_EVENT, eventRings } from "@/hooks/use-live-updates";
import { ringsTouchBoard, ringsTouchChat, ringsTouchOwnWork } from "@/lib/live-rings";
import { PostPlanReview } from "@/components/milestones/PostPlanReview";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProTag } from "@/components/ProTag";
import { FoundingBadge } from "@/components/FoundingBadge";
import type { FormEvent } from "react";
import { Link, Navigate, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, CheckCircle2, ClipboardList, CreditCard, FileText, Flag, RotateCcw, Send, Timer, LoaderCircle, Plus, ShieldCheck, Star, Search, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { TaskStatusBadge } from "@/components/tasks/TaskStatusBadge";
import { money } from "@/lib/currency";
import { marketplaceFee } from "@/lib/wallet";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/contexts/auth-context";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { FIXED_PRICE_MIN, TASK_CATEGORIES, autoApproveAt, clientTaskGroup, deadlineToIso, splitWorkerTasks, formatCountdown, isOverdueTask, isUrgentTask, overdueTag, taskFormSchema, toDeadlineInput, workTimerEnd } from "@/lib/tasks";
import { UPLOAD_LIMIT_LABEL, UPLOAD_TOO_BIG, uploadTooBig } from "@/lib/task-files";
import { ClientPresenceLine, useClientPresence } from "@/components/app/ClientPresence";
import { startWhopCheckout } from "@/lib/checkout";
import type { TaskCategory } from "@/lib/tasks";
import { toast } from "@/hooks/use-toast";
import { RatingForm } from "@/components/tasks/RatingForm";
import { ClientRatingDialog } from "@/components/tasks/ClientRatingDialog";
import { HomeProPromotion } from "@/components/HomeProPromotion";
import { CompletionApproval } from '@/components/tasks/CompletionApproval';
import { TaskWorkspaceTabs } from "@/components/tasks/TaskWorkspaceTabs";
import { NegotiationPanel } from "@/components/tasks/NegotiationPanel";
import { canExpressInterest, negotiationStatusLabel, negotiationTaskState, showNegotiationActions, type Negotiation } from "@/lib/negotiations";
import { isHighValue, type PlanConfig, type WorkerFeed, type ClientUsage } from '@/lib/plans';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { TaskTagsInput } from "@/components/tasks/TaskTagsInput";
import { BrowseRatedWorkers } from '@/components/tasks/BrowseRatedWorkers';
import { PaymentDue } from "@/components/tasks/PaymentDue";
import { HourlyReview, HourlyTimer, useTaskTimer } from "@/components/tasks/HourlyWork";
import { formatHours, hourlyAmount, hourlyLabel, hourlyOfferError, isHourly, reportedHoursError, secondsToHours, trackedSeconds } from "@/lib/hourly";
import { workerPayoutVerified, workerWhopApproved } from "@/lib/payouts";
import { usePayoutGate } from "@/hooks/use-payout-gate";
import { PayoutSetupNotice } from "@/components/app/PayoutSetupNotice";
import { AppHeader } from "@/components/app/AppHeader";
import { WorkerReputation } from "@/components/app/WorkerReputation";
import { TaskProgressTrack } from "@/components/milestones/TaskProgressTrack";
import { usePhaseOverview } from "@/hooks/use-blueprint";
import { ProjectAgreements } from "@/components/tasks/ProjectAgreements";
import { ReportUserButton } from "@/components/app/ReportUserButton";
import { ClientProfileButton } from "@/components/app/ClientProfileButton";
import { UserAvatar } from "@/components/app/UserAvatar";
import { WorkerDisputeButton } from "@/components/tasks/WorkerDisputeButton";
import { DisputeEvidenceLinks, addEvidenceFile } from "@/components/tasks/DisputeEvidenceLinks";
import { LINK_SHARING_REMINDER, isSecureLink } from "@/lib/links";
import { ClientSlotsEditor, ScheduledCallsPanel, WorkerScheduledBoard } from "@/components/tasks/ScheduledWorkflow";
import { TaskClientActions } from "@/components/tasks/TaskClientActions";
import { TaskPublicToggle } from "@/components/tasks/TaskPublicToggle";
import { Checkbox } from "@/components/ui/checkbox";
import { clearDraft, clearIntent, loadDraft } from "@/lib/intent";
import { AuthorizePaymentMethodButton } from "@/components/app/AuthorizePaymentMethod";
import { highValueBlocked, HIGH_VALUE_COMING_SOON, pricingTier } from "@/lib/task-lifecycle";
import { useHighValueEnabled } from "@/hooks/use-feature-flags";
import { ComingSoonRoadmap } from "@/components/tasks/ComingSoon";
import { suggestTags } from "@/lib/tag-suggestions";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { workerHasFullAccess } from "@/lib/plans";
import { DateTimePicker } from "@/components/ui/date-picker";
import { FavoriteWorkers } from "@/components/app/WorkerCard";
import { activityForRole } from "@/lib/dashboard-activity";
import { TaskMessageBadge } from '@/components/tasks/TaskMessageBadge';

type Task = Tables<"tasks">;
type Submission = Tables<"submissions">;

type TaskFormState = {
  title: string;
  description: string;
  category: TaskCategory | "";
  fixed_price: string;
  pricing_type: "fixed" | "hourly";
  /** Set on the draft once the client is back from authorising the card for this hourly post. */
  cardAuthorized?: boolean;
  sourceDraftId?: string;
  preferredWorkerId?: string;
  /** New fixed-price posts show a public preview unless the client switches it off here. */
  publicPreview?: boolean;
  hourly_rate: string;
  max_hours: string;
  deadline: string;
  tags: string[];
  urgent: boolean;
};

const TASK_DRAFT_KEY = "ffo-task-draft";
const emptyTaskForm: TaskFormState = { title: "", description: "", category: "", fixed_price: "", pricing_type: "fixed", hourly_rate: "", max_hours: "", deadline: "", tags: [], urgent: false };

const formatDate = (value: string | null) => {
  if (!value) return null;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
};

const formatDateTime = (value: string | Date) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

const formatStatus = (value: Task["status"]) => value.charAt(0).toUpperCase() + value.slice(1);

const Countdown = ({ expiresAt, onExpire }: { expiresAt: string; onExpire: () => void }) => {
  const [now, setNow] = useState(() => Date.now());
  const notified = useRef(false);
  const callback = useRef(onExpire);
  callback.current = onExpire;
  const remaining = new Date(expiresAt).getTime() - now;
  useEffect(() => {
    notified.current = false;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);
  useEffect(() => {
    if (remaining <= 0 && !notified.current) {
      notified.current = true;
      callback.current();
    }
  }, [remaining]);
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-sm tabular-nums ${remaining < 15 * 60 * 1000 ? "text-destructive" : "text-primary"}`}>
      <Timer className="h-4 w-4" aria-hidden="true" /> {formatCountdown(remaining)}
    </span>
  );
};

const Dashboard = ({ toolsOnly = false }: { toolsOnly?: boolean }) => {
  const { user, profile, role, teamRole, refreshProfile, loading: authLoading } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [tasksError, setTasksError] = useState("");
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const projects = useMyProjects();
  const agreements = useProjectAgreements(toolsOnly ? undefined : user?.id, role);
  const { load: reloadAgreements, pending } = agreements;
  useEffect(() => {
    if (tasks.length) void reloadAgreements();
  }, [tasks.length, reloadAgreements]);
  const [requireCall, setRequireCall] = useState(false);
  const [booking, setBooking] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  useEffect(() => {
    if (!createOpen) { setRequireCall(false); setBooking(""); }
  }, [createOpen]);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [form, setForm] = useState<TaskFormState>(emptyTaskForm);
  // Returning from Whop payment setup: reopen the task form with the saved draft.
  useEffect(() => {
    const draft = sessionStorage.getItem(TASK_DRAFT_KEY);
    if (!draft || !new URLSearchParams(window.location.search).has("payment_method")) return;
    sessionStorage.removeItem(TASK_DRAFT_KEY);
    try {
      const saved = { ...emptyTaskForm, ...JSON.parse(draft) } as TaskFormState;
      setForm(saved); setCreateOpen(true);
      // An hourly post that just went through card authorisation is posted without another click.
      if (saved.pricing_type === "hourly" && saved.cardAuthorized) setPendingHourly(saved);
    } catch { /* ignore bad draft */ }
    void refreshProfile?.();
  }, [refreshProfile]);
  const [pendingHourly, setPendingHourly] = useState<TaskFormState | null>(null);
  const [formError, setFormError] = useState("");
  const [confirmCancelPost, setConfirmCancelPost] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const { key: visit } = useLocation();
  const connecting = useConnectingFlags();
  const backToConnecting = connectingReturn(searchParams);
  const [acceptedTask, setFocusTaskId] = useState<string | null>(null);
  const focusTaskId = searchParams.get("applicants") ?? acceptedTask;
  const [savingTask, setSavingTask] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [lockingTaskId, setLockingTaskId] = useState<string | null>(null);
  const [interestTask, setInterestTask] = useState<Task | null>(null);
  const [allNegotiations, setNegotiations] = useState<Negotiation[]>([]);
  const negotiations = user && role ? activityForRole(allNegotiations, user.id, role) : [];
  const [selectedNegotiationId, setSelectedNegotiationId] = useState<string | null>(null);
  const [negotiationError, setNegotiationError] = useState('');
  const [hiddenHighValueCount, setHiddenHighValueCount] = useState(0);
  const highValueEnabled = useHighValueEnabled();
  const [planConfig, setPlanConfig] = useState<PlanConfig | null>(null);
  const [clientUsage, setClientUsage] = useState<ClientUsage | null>(null);
  const navigate = useNavigate();
  const setWorkspaceTab = (tab: string) => setSearchParams(prev => { const next = new URLSearchParams(prev); for (const k of ["applicants", "application", "submission", "feedback", "agreement"]) next.delete(k); if (tab === 'tasks') next.delete('tab'); else next.set('tab', tab); return next; }, { replace: true });
  const deepTaskId = searchParams.get('task');
  const hasPanel = searchParams.has('panel');
  const previousTask = useRef(deepTaskId);
  useEffect(() => {
    if (previousTask.current && !deepTaskId) {
      setChatTask(null);
      setSelectedNegotiationId(null);
    }
    previousTask.current = deepTaskId;
  }, [deepTaskId]);
  const deepNegotiationId = searchParams.get('negotiation');
  useEffect(() => {
    if (!deepTaskId || !user || !role) return;
    let active = true;
    if (deepNegotiationId) {
      void supabase.rpc('negotiation_conversations').then(({ data, error }) => {
        if (!active) return;
        const list = (data ?? []) as unknown as Negotiation[];
        const requested = list.find(n => n.id === deepNegotiationId && n.task_id === deepTaskId && (n.client_id === user.id || n.worker_id === user.id));
        if (error || !requested) { toast({ variant: 'destructive', title: 'Conversation could not be opened' }); return; }
        setNegotiations(list); setChatTask(null); setSelectedNegotiationId(requested.id);
      });
      return () => { active = false; };
    }
    // RLS checks access for either participant, including completed and disputed projects.
    void supabase.from('tasks').select('*').eq('id', deepTaskId).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error || !data) { toast({ variant: 'destructive', title: 'Task details could not be opened' }); return; }
      setSelectedNegotiationId(null);
      setChatTask(data); setWorkspaceNoChat(false);
      if (!hasPanel) setSearchParams(prev => { const next = new URLSearchParams(prev); next.set('panel', 'details'); return next; }, { replace: true });
    });
    return () => { active = false; };
  }, [deepTaskId, deepNegotiationId, hasPanel, user, role, setSearchParams]);
  const selectedNegotiation = allNegotiations.find(n => n.id === selectedNegotiationId);
  // Accepting or declining an interested worker straight from the task post (confirmed in a pop-up first).
  const [decision, setDecision] = useState<{ id: string; taskId: string; worker: string; title: string; accept: boolean } | null>(null);
  const [decisionBusy, setDecisionBusy] = useState(false);
  // Back from Whop after paying for a new task: the task appears as soon as the payment is confirmed.
  useEffect(() => {
    if (!searchParams.has('posted')) return;
    const postId = searchParams.get('posted') ?? '';
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('posted'); return next; }, { replace: true });
    const stay = () => toast({ title: "Thanks — payment sent", description: "Your task is created and goes live as soon as the payment is confirmed. This usually takes a few seconds." });
    // With Connecting on, the client continues on the globe, which waits there for the payment confirmation. The param is consumed, so a reload never redirects again.
    if (!/^[0-9a-f-]{36}$/i.test(postId)) { stay(); return; }
    // Re-opened tasks and accepted quotations go straight to a worker, not to the open market, so they stay here.
    void Promise.all([supabase.from('platform_config').select('enabled').eq('key', 'connecting_enabled').maybeSingle(), supabase.from('pending_task_posts').select('reopen_request_id,quote_offer_id').eq('id', postId).maybeSingle()]).then(([{ data: flag }, { data: posted }]) => { if (flag?.enabled && posted && !posted.reopen_request_id && !posted.quote_offer_id) navigate(`/connecting?published=${postId}`); else stay(); });
  }, [searchParams, setSearchParams, navigate]);

  // "Post a task" on Home opens the form here.
  useEffect(() => {
    if (!searchParams.has('new') || role !== 'client') return;
    setEditingTask(null); setFormError(""); setCreateOpen(true);
    // Notes a visitor wrote on the public globe before registering: restored once for review, never posted automatically.
    if (searchParams.get('draft') === 'explore') { const d = loadDraft(); if (d) setForm({ ...emptyTaskForm, title: d.title, description: d.description, fixed_price: d.budget, deadline: d.deadline }); }
    clearIntent();
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('new'); next.delete('draft'); return next; }, { replace: true });
  }, [searchParams, setSearchParams, role]);
  // Wait for the requested row to be rendered. A profile return takes
  // precedence over its enclosing Applicants panel, even after a refetch.
  const focusedVisit = useRef("");
  useEffect(() => {
    if (tasksLoading || deepTaskId || focusedVisit.current === visit) return;
    const storageKey = "review-applicant:" + visit;
    const row = sessionStorage.getItem(storageKey);
    const panel = ["applicants", "application", "submission", "feedback"].find(k => searchParams.has(k));
    const target = row ?? (panel && panel + "-" + searchParams.get(panel));
    if (!target) return;
    const el = document.getElementById(target);
    if (!el) return;
    const frame = requestAnimationFrame(() => {
      focusedVisit.current = visit;
      sessionStorage.removeItem(storageKey);
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  });
  useEffect(() => {
    if (acceptedTask) document.getElementById("task-" + acceptedTask)?.scrollIntoView({ block: "center" });
  }, [acceptedTask]);

  const loadNegotiations = useCallback(async () => {
    const { data, error } = await supabase.rpc('negotiation_conversations');
    if (error) setNegotiationError('Negotiations could not be loaded. Please refresh.');
    else { setNegotiations(data as unknown as Negotiation[]); setNegotiationError(''); }
  }, []);
  const [myLocked, setMyLocked] = useState<Task[]>([]);
  const [submitTask, setSubmitTask] = useState<Task | null>(null);
  const [submitHours, setSubmitHours] = useState("");
  const submitTimer = useTaskTimer(submitTask && isHourly(submitTask) ? submitTask.id : null);
  const [submitText, setSubmitText] = useState("");
  const [submitUrl, setSubmitUrl] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitFile, setSubmitFile] = useState<File | null>(null);
  const [mySubmitted, setMySubmitted] = useState<Task[]>([]);
  const [submissionsByTask, setSubmissionsByTask] = useState<Record<string, Submission>>({});
  const [reviewing, setReviewing] = useState<{ task: Task; action: "revision" | "dispute" } | null>(null);
  const [reviewComment, setReviewComment] = useState("");
  const [disputeEvidence, setDisputeEvidence] = useState("");
  const [disputeFile, setDisputeFile] = useState<File | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [reviewBusy, setReviewBusy] = useState<string | null>(null);
  const [approvalTask, setApprovalTask] = useState<Task | null>(null);
  const [myApproved, setMyApproved] = useState<Task[]>([]);
  const [ratedTaskIds, setRatedTaskIds] = useState<Set<string>>(new Set());
  const [ratingClientTask, setRatingClientTask] = useState<Task | null>(null);
  const [badges, setBadges] = useState<Record<string, { name: string; rating_avg: number; verified: boolean }>>({});
  const isAdmin = teamRole !== null;
  const [chatTask, setChatTask] = useState<Pick<Task, "id" | "title" | "status" | "client_id" | "locked_by"> | null>(null);
  const canTakeWork = workerPayoutVerified(profile);
  const { requirePayout } = usePayoutGate();
  // Workers see when the client behind each task was last active.
  // Timeline opens the task workspace without the conversation; Messages opens it with it.
  const [workspaceNoChat, setWorkspaceNoChat] = useState(false);
  const phaseOverview = usePhaseOverview(role === "client" ? tasks.filter(t => clientTaskGroup(t.status) === "ongoing").map(t => t.id) : [...myLocked, ...mySubmitted, ...tasks.filter(t => negotiations.some(n => n.task_id === t.id && n.status === 'active'))].map(t => t.id));
  const clientPresence = useClientPresence(role === "worker" ? [...tasks, ...myLocked, ...mySubmitted].map(t => t.id) : []).data ?? {};

  const loadSubmissions = useCallback(async (list: Task[]) => {
    const submittedIds = list.filter((t) => t.status === "submitted").map((t) => t.id);
    if (!submittedIds.length) { setSubmissionsByTask({}); return; }
    const { data: subs, error } = await supabase.from("submissions").select("*")
      .in("task_id", submittedIds).order("submitted_at", { ascending: false });
    if (error) return;
    const latest: Record<string, Submission> = {};
    (subs ?? []).forEach((sub) => { if (!latest[sub.task_id]) latest[sub.task_id] = sub; });
    setSubmissionsByTask(latest);
  }, []);

  const workerTaskQuery = useCallback((kind: 'locked' | 'submitted' | 'completed') => {
    const query = supabase.from('tasks').select('*').eq('locked_by', user!.id);
    return kind === 'completed' ? query.in('status', ['approved', 'resolved']).order('created_at', { ascending: false })
      : query.eq('status', kind).order(kind === 'locked' ? 'lock_expires_at' : 'created_at', { ascending: kind === 'locked' });
  }, [user]);

  const loadTasks = useCallback(async (background = false) => {
    if (!user || !role) return;
    if (!background) setTasksLoading(true);
    setTasksError("");

    if (role === "worker") await supabase.rpc("release_expired_locks");
    // Dashtask posts nobody took are taken down at the client's deadline (also run by the hourly sweep).
    await supabase.rpc("expire_dashtask_posts");
    // Work the client has not reviewed within 24 hours is approved automatically (no scheduled job: it runs when either side opens the workspace).
    await supabase.rpc("auto_approve_overdue_submissions");
    await supabase.rpc("sync_hourly_work");

    // Start secondary details alongside the task reads, without letting them
    // hold the first task-card paint hostage. Keep cleanup above the reads.
    const activity = Promise.all([
      loadNegotiations(),
      supabase.from("ratings").select("task_id").eq("rater_id", user.id),
    ]);
    const [mainResult, usage, lockedRes, approvedRes, submittedRes] = await Promise.all([
      role === 'client'
        ? supabase.from('tasks').select('*').eq('client_id', user.id).order('created_at', { ascending: false })
        : supabase.rpc('worker_task_feed'),
      role === 'client' ? supabase.rpc('client_plan_usage') : Promise.resolve(null),
      role === 'worker' ? workerTaskQuery('locked') : Promise.resolve(null),
      role === 'worker' ? workerTaskQuery('completed') : Promise.resolve(null),
      role === 'worker' ? workerTaskQuery('submitted') : Promise.resolve(null),
    ]);

    let data: Task[] | null = null;
    let error: { message: string } | null = mainResult.error;
    if (role === 'client') {
      data = mainResult.data as Task[] | null; error = error ?? usage?.error ?? null;
      if (usage && !usage.error) { const current = usage.data as unknown as ClientUsage; setClientUsage(current); setPlanConfig(current.config); }
    } else {
      setMyLocked((lockedRes?.data as Task[] | null) ?? []);
      setMyApproved((approvedRes?.data as Task[] | null) ?? []);
      const submitted = (submittedRes?.data as Task[] | null) ?? [];
      setMySubmitted(submitted);
      if (!error) { const feed = mainResult.data as unknown as WorkerFeed; data = feed.tasks; setHiddenHighValueCount(feed.hidden_high_value_count); setPlanConfig(feed.config); }
    }

    if (error) {
      setTasksError("Tasks could not be loaded. Please try again.");
      setTasks([]);
    } else {
      setTasks(data ?? []);
    }
    setTasksLoading(false);

    const details = role === 'worker'
      ? loadSubmissions((submittedRes?.data as Task[] | null) ?? [])
      : !error ? Promise.all([
          loadSubmissions(data ?? []),
          (async () => {
            const workerIds = [...new Set((data ?? []).map(t => t.locked_by).filter(Boolean))] as string[];
            if (!workerIds.length) { setBadges({}); return; }
            const { data: rows, error: badgeError } = await supabase.rpc("worker_badges", { _worker_ids: workerIds });
            if (badgeError) return;
            const map: Record<string, { name: string; rating_avg: number; verified: boolean }> = {};
            (rows ?? []).forEach(x => { map[x.user_id] = { name: x.name, rating_avg: Number(x.rating_avg), verified: x.verified }; });
            setBadges(map);
          })(),
        ]) : Promise.resolve();

    // Action callers can still await all refreshed details; cards are already visible.
    const [[, ratingsRes]] = await Promise.all([activity, details]);
    setRatedTaskIds(new Set((ratingsRes.data ?? []).map((x) => x.task_id)));
  }, [user, role, loadNegotiations, loadSubmissions, workerTaskQuery]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks, profile?.plan]);

  useEffect(() => {
    if (!user || !role) return;
    const loadFeed = () => void supabase.rpc('worker_task_feed').then(({ data, error }) => { if (!error) { const feed = data as unknown as WorkerFeed; setTasks(feed.tasks); setHiddenHighValueCount(feed.hidden_high_value_count); setPlanConfig(feed.config); } });
    const refreshLive = (event?: Event) => {
      if (document.visibilityState !== 'visible') return;
      const rings = eventRings(event);
      if (!ringsTouchOwnWork(rings)) {
        // Someone else's post or a chat message leaves this member's own projects as they are.
        if (role === 'worker' && ringsTouchBoard(rings)) loadFeed();
        if (ringsTouchChat(rings)) void loadNegotiations();
        return;
      }
      void loadNegotiations();
      if (role === 'client') {
        void supabase.from('tasks').select('*').eq('client_id', user.id).order('created_at', { ascending: false }).then(async ({ data, error }) => { if (error) return; setTasks(data ?? []); await loadSubmissions(data ?? []); });
        void supabase.rpc('client_plan_usage').then(({ data, error }) => { if (!error) setClientUsage(data as unknown as ClientUsage); });
      } else {
        loadFeed();
      }
      if (role === 'worker') {
        void workerTaskQuery('completed').then(({ data, error }) => { if (!error) setMyApproved(data ?? []); });
        void workerTaskQuery('locked').then(({ data, error }) => { if (!error) setMyLocked(data ?? []); });
        void workerTaskQuery('submitted').then(async ({ data, error }) => { if (error) return; setMySubmitted(data ?? []); await loadSubmissions(data ?? []); });
      }
    };
    // Live rings bring changes at once; the timer is only the safety net, and coming back to the tab catches up on rings missed while hidden.
    const timer = window.setInterval(() => refreshLive(), FALLBACK_REFRESH_MS);
    window.addEventListener(LIVE_EVENT, refreshLive);
    document.addEventListener('visibilitychange', refreshLive);
    return () => { window.clearInterval(timer); window.removeEventListener(LIVE_EVENT, refreshLive); document.removeEventListener('visibilitychange', refreshLive); };
  }, [user, role, loadNegotiations, loadSubmissions, workerTaskQuery]);

  const proPlan = workerHasFullAccess(profile?.plan);

  const handleSignOut = async () => {
    setSigningOut(true);
    await supabase.auth.signOut({ scope: "local" });
    setSigningOut(false);
  };

  /** Posts an hourly task. Right after card authorisation the confirmation can arrive a few seconds late, so `attempts` retries only that refusal. */
  const postHourly = async (f: TaskFormState, attempts = 1) => {
    setFormError("");
    setSavingTask(true);
    let message = "";
    for (let i = 0; i < attempts; i++) {
      const { data: hourlyTask, error } = f.sourceDraftId
        ? await supabase.rpc("post_client_hourly_draft", { _draft_id: f.sourceDraftId, _configuration: { ...f, deadline: deadlineToIso(f.deadline) }, _worker_id: f.preferredWorkerId ?? null })
        : await supabase.rpc("post_hourly_task", { _title: f.title, _description: f.description, _category: f.category, _rate: Number(f.hourly_rate), _max_hours: Number(f.max_hours), _deadline: deadlineToIso(f.deadline), _tags: f.tags, _urgent: true });
      if (!error) {
        if (!f.sourceDraftId && f.preferredWorkerId && hourlyTask) {
          const { error: preferenceError } = await supabase.rpc('set_task_preferred_worker', { _post_id: null, _task_id: hourlyTask.id, _worker_id: f.preferredWorkerId });
          if (preferenceError) toast({ variant: 'destructive', title: 'Task posted, but professional selection was not saved', description: preferenceError.message });
        }
        setSavingTask(false);
        setForm(emptyTaskForm);
        setCreateOpen(false);
        toast({ title: "Card authorised, hourly task is live", description: "It is listed in Dashtask, where professionals can now send their interest. Your card is charged only at the end, for the hours you approve." });
        void refreshProfile?.();
        await loadTasks();
        return;
      }
      message = error.message;
      if (!/payment method/i.test(message)) break;
      if (i < attempts - 1) await new Promise(resolve => window.setTimeout(resolve, 2500));
    }
    setSavingTask(false);
    setFormError(/payment method/i.test(message) ? "Your card authorisation is not confirmed yet. Wait a moment, then press Post hourly task." : message);
  };
  useEffect(() => {
    if (!pendingHourly || !user || role !== "client") return;
    setPendingHourly(null);
    void postHourly(pendingHourly, 8);
  }, [pendingHourly, user, role]); // eslint-disable-line react-hooks/exhaustive-deps

  const viewingOverdue = searchParams.get('tab') === 'overdue';
  const unreadOverdueIds = role === 'client' ? tasks.filter(t => isUnreadOverdueTask(t)).map(t => t.id).sort().join(',') : '';
  useEffect(() => {
    if (role !== 'client' || authLoading || toolsOnly || !viewingOverdue || tasksLoading || tasksError || !unreadOverdueIds) return;
    const ids = unreadOverdueIds.split(',');
    let active = true;
    void supabase.rpc('mark_overdue_tasks_read', { _task_ids: ids }).then(({ data, error }) => {
      if (!active) return;
      if (error) {
        toast({ variant: 'destructive', title: 'Viewed tasks could not be saved', description: 'Please reopen Expired / Overdue to try again.' });
        return;
      }
      setTasks(previous => previous.map(task => ids.includes(task.id) ? { ...task, client_overdue_read_at: data } : task));
    });
    return () => { active = false; };
  }, [role, authLoading, toolsOnly, viewingOverdue, tasksLoading, tasksError, unreadOverdueIds]);

  if (authLoading) {
    return (
      <main className="workspace-theme flex min-h-screen items-center justify-center bg-background text-foreground">
        <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading workspace" />
      </main>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (toolsOnly && role !== 'client') return <Navigate to="/dashboard" replace />;
  if (!toolsOnly && role === 'client' && searchParams.has('tool')) return <Navigate to={`/client-tools?${searchParams.toString()}`} replace />;
  if (!toolsOnly && role === 'client' && searchParams.get('view') === 'preferred') return <Navigate to="/client-tools?tool=preferred" replace />;

  const handleCreateTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || role !== "client") return;

    const hourly = !editingTask && form.pricing_type === "hourly";
    const result = taskFormSchema.safeParse(hourly ? { ...form, fixed_price: "" } : form);
    if (!result.success) {
      setFormError(result.error.issues[0]?.message ?? "Check the task details and try again.");
      return;
    }

    // Hourly tasks go live without a payment or a milestone plan: the authorised card is charged at the end for the approved hours.
    if (hourly) {
      const offerError = hourlyOfferError(form.hourly_rate, form.max_hours);
      // Hourly tasks have no deadline date and always go to Dashtask (post_hourly_task enforces the tag).
      if (offerError) { setFormError(offerError); return; }
      if (!deadlineToIso(form.deadline) || new Date(deadlineToIso(form.deadline)!).getTime() <= Date.now()) { setFormError("Choose a future Deliver by date and time."); return; }
      // Owner's rule: the next step after rate and hours is always card authorisation; the task is posted on the way back.
      if (!form.cardAuthorized) {
        setFormError("");
        setSavingTask(true);
        try {
          sessionStorage.setItem(TASK_DRAFT_KEY, JSON.stringify({ ...form, cardAuthorized: true }));
          window.location.href = await startWhopCheckout({ kind: "payment_method" });
        } catch (e) {
          sessionStorage.removeItem(TASK_DRAFT_KEY);
          setSavingTask(false);
          setFormError((e as Error).message || "Card authorisation could not be opened. Try again.");
        }
        return;
      }
      await postHourly(form);
      return;
    }

    if (highValueBlocked(result.data.max_price, highValueEnabled)) { setFormError(HIGH_VALUE_COMING_SOON); return; }

    const selection = !editingTask && requiresSelection(result.data.max_price);
    if (selection && requireCall && !bookingPage(booking)) {
      setFormError("Enter an HTTPS booking page, not a meeting room or public calendar.");
      return;
    }
    const deadlineIso = deadlineToIso(result.data.deadline);
    if (!deadlineIso) { setFormError("Choose a valid deadline."); return; }
    setFormError("");
    setSavingTask(true);
    // A new fixed-price task is paid first: the task itself is created only when Whop confirms the payment.
    if (!editingTask && result.data.max_price !== null) {
      const { data: post, error: postError } = form.sourceDraftId
        ? await supabase.rpc("start_client_draft_post", { _draft_id: form.sourceDraftId, _configuration: { ...form, deadline: deadlineIso }, _worker_id: form.preferredWorkerId ?? null })
        : await supabase.rpc("start_task_post", {
        _title: result.data.title,
        _description: result.data.description,
        _category: result.data.category,
        _price: result.data.max_price,
        _deadline: deadlineIso,
        _tags: form.tags,
        _urgent: false,
      });
      if (postError || !post) { setSavingTask(false); setFormError(postError?.message ?? "Your task could not be saved. Try again."); return; }
      if (selection) {
        const { error } = await fixedHiringRpc("configure_fixed_call", {
          _post: post.id, _required: requireCall, _url: requireCall ? booking.trim() : "",
        });
        if (error) { setSavingTask(false); setFormError(error.message); return; }
      }
      if (!form.sourceDraftId && form.preferredWorkerId) {
        const { error: preferenceError } = await supabase.rpc('set_task_preferred_worker', { _post_id: post.id, _task_id: null, _worker_id: form.preferredWorkerId });
        if (preferenceError) toast({ variant: 'destructive', title: 'Task saved, but professional selection was not saved', description: preferenceError.message });
      }
      if (form.publicPreview === false) {
        const { error: previewError } = await supabase.rpc('set_post_public_preview', { _post_id: post.id, _on: false });
        if (previewError) toast({ variant: 'destructive', title: 'Task saved, but the public preview is still on', description: 'You can switch it off on the task once it is live.' });
      }
      clearDraft();
      // Next step: the milestone plan is prepared from these details and reviewed before payment (PostPlanReview).
      setSavingTask(false);
      setCreateOpen(false);
      setSearchParams(prev => { const next = new URLSearchParams(prev); next.set('post', post.id); return next; }, { replace: true });
      return;
    }
    const { error } = await supabase.rpc("submit_task_placement", {
      _task_id: editingTask?.id,
      _title: result.data.title,
      _description: result.data.description,
      _category: result.data.category,
      _min_price: result.data.min_price,
      _max_price: result.data.max_price,
      _deadline: deadlineIso,
      _tags: form.tags,
    });
    setSavingTask(false);

    if (error) {
      setFormError(error.message);
      return;
    }

    setForm(emptyTaskForm);
    setCreateOpen(false);
    setEditingTask(null);
    toast(pricingTier(result.data.max_price) === "standard" ? { title: "Task posted", description: "Pay under Payment Due and it goes live for professionals straight away. No approval wait." } : { title: "Task posted", description: "Add 2–4 call times so a professional can book a call to agree the budget." });
    await loadTasks();
  };

  const handleInterest = async (taskId: string) => {
    if (role !== "worker" || lockingTaskId) return;
    setLockingTaskId(taskId);

    const { data, error } = await supabase.rpc("start_task_negotiation", { _task_id: taskId });
    if (error) {
      toast({
        variant: "destructive",
        title: "Could not take this task",
        description: error.message,
      });
      await loadTasks();
    } else {
      setInterestTask(null);
      await loadTasks();
      if (data?.status === 'accepted') {
        toast({ title: "Task assigned to you", description: "Your work timer has started. Chat with the client to get going." });
        await openSelectedTaskChat(taskId);
      } else if (data) {
        toast({ title: "Interest sent", description: "The client will review your profile and accept or decline. There's no time limit." });
        setSelectedNegotiationId(data.id);
      }
    }
    setLockingTaskId(null);
  };

  const openSelectedTaskChat = async (taskId: string) => {
    const { data, error } = await supabase.from('tasks').select('*').eq('id', taskId).maybeSingle();
    if (error || !data) { toast({ variant: 'destructive', title: 'Task is no longer assigned to you' }); return; }
    setChatTask(data);
    setWorkspaceNoChat(false);
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.set('panel', 'messages'); return next; }, { replace: true });
  };

  const handleSubmitWork = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!submitTask) return;
    const url = submitUrl.trim();
    if (!url && !submitFile) {
      setSubmitError("Add a link to your work or upload a file.");
      return;
    }
    if (url && !isSecureLink(url)) {
      setSubmitError("Links must start with https://");
      return;
    }
    if (submitFile && uploadTooBig(submitFile.size)) {
      setSubmitError(UPLOAD_TOO_BIG);
      return;
    }
    if (isHourly(submitTask)) {
      const hoursError = reportedHoursError(submitHours, Number(submitTask.max_hours), Number(submitTask.hourly_rate));
      if (hoursError) { setSubmitError(hoursError); return; }
    }
    setSubmitError("");
    setSubmitting(true);
    if (isHourly(submitTask)) {
      const { error: hoursFailed } = await supabase.rpc("report_task_hours", { _task_id: submitTask.id, _hours: Number(submitHours) });
      if (hoursFailed) { setSubmitting(false); setSubmitError(hoursFailed.message); return; }
    }
    let filePath: string | null = null;
    if (submitFile) {
      const safeName = submitFile.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      filePath = `${submitTask.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage.from("submission-files").upload(filePath, submitFile);
      if (uploadError) {
        setSubmitting(false);
        setSubmitError("Your file could not be uploaded. Try again.");
        return;
      }
    }
    const { error } = await supabase.rpc("submit_task_work", {
      _task_id: submitTask.id,
      _deliverable_text: submitText,
      _deliverable_url: url || null,
      _deliverable_file_path: filePath,
    });
    setSubmitting(false);
    if (error) {
      setSubmitError(error.message || "Your work could not be submitted. Please try again.");
      await loadTasks();
      return;
    }
    setSubmitTask(null);
    setSubmitHours("");
    setSubmitText("");
    setSubmitUrl("");
    setSubmitFile(null);
    toast({ title: "Work submitted", description: "The client can now review your submission." });
    await loadTasks();
  };

  const runReview = async (task: Task, action: "approve" | "revision" | "dispute", comment?: string) => {
    setReviewBusy(task.id);
    const { error } = await supabase.rpc("review_submission", { _task_id: task.id, _action: action, _comment: comment ?? null });
    setReviewBusy(null);
    if (error) return error;
    const messages = {
      approve: ["Work approved", "Net earnings have been credited to the professional’s wallet."],
      revision: ["Revision requested", "The task is back with the professional."],
      dispute: ["Dispute opened", "The task is flagged for admin review."],
    } as const;
    toast({ title: messages[action][0], description: messages[action][1] });
    await loadTasks();
    return null;
  };

  const handleReviewSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reviewing) return;
    if (reviewing.action === "revision" && !reviewComment.trim()) {
      setReviewError("Explain what needs to change.");
      return;
    }
    if (reviewing.action === "dispute" && disputeFile && uploadTooBig(disputeFile.size)) { setReviewError(UPLOAD_TOO_BIG); return; }
    const evidence = disputeEvidence.trim();
    if (reviewing.action === "dispute" && evidence && !isSecureLink(evidence)) { setReviewError("Evidence must be a link that starts with https://"); return; }
    const error = await runReview(reviewing.task, reviewing.action, reviewComment.trim().slice(0, 2000));
    if (!error && reviewing.action === "dispute" && evidence) {
      const { error: evidenceError } = await supabase.rpc("add_dispute_evidence", { _task_id: reviewing.task.id, _url: evidence });
      if (evidenceError) toast({ title: "Dispute opened, but evidence wasn't saved", description: "Add it again from the task card.", variant: "destructive" });
      setDisputeEvidence("");
    }
    if (!error && reviewing.action === "dispute" && disputeFile) {
      const fileFailed = await addEvidenceFile(reviewing.task.id, disputeFile);
      if (fileFailed) toast({ title: "Dispute opened, but the file wasn't saved", description: "Attach it again from the task card.", variant: "destructive" });
      setDisputeFile(null);
    }
    if (error) { setReviewError("This could not be saved. Refresh and try again."); return; }
    setReviewing(null);
    setReviewComment("");
  };

  /** Opens the task's workspace on its Progress tab, where phases are checked. */
  const openTaskProgress = (task: Pick<Task, "id" | "title" | "status" | "client_id" | "locked_by">) => {
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.set("panel", "progress"); return next; }, { replace: true });
    setChatTask(task);
  };

  /** Opens the task's timeline and brief, without the conversation. */
  const openTaskDetails = (task: Pick<Task, "id" | "title" | "status" | "client_id" | "locked_by">) => {
    setWorkspaceNoChat(true);
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.set("panel", "details"); return next; }, { replace: true });
    setChatTask(task);
  };

  const openFile = async (path: string) => {
    const { data, error } = await supabase.storage.from("submission-files").createSignedUrl(path, 300);
    if (error || !data) { toast({ variant: "destructive", title: "File could not be opened" }); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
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

  const openToolConfiguration = (configuration: TaskConfiguration, draftId?: string, workerId?: string) => {
    setEditingTask(null); setForm({ ...emptyTaskForm, ...configuration, sourceDraftId: draftId, preferredWorkerId: workerId });
    setFormError(''); setCreateOpen(true);
    setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('tool'); next.delete('tab'); next.delete('view'); return next; }, { replace: true });
  };
  const openHistoryTask = (id: string) => setSearchParams(prev => { const next = new URLSearchParams(prev); next.set('task', id); return next; }, { replace: true });
  const toolValue = searchParams.get('tool');
  const activeTool = role === 'client' && isClientTool(toolValue) ? toolValue : null;
  const isClient = role === "client";
  const isPro = profile.plan === 'pro';
  // Posting never depends on profile completion (owner's rule).
  const postingAllowed = true;
  const formDirty = Boolean(form.title.trim() || form.description.trim() || form.category || form.fixed_price.trim() || form.hourly_rate.trim() || form.max_hours.trim() || form.deadline || form.tags.length);
  const closeTaskForm = () => { if (!editingTask && formDirty) setConfirmCancelPost(true); else setCreateOpen(false); };
  // New fixed-price tasks go straight to payment; only scheduled (call-first) projects and returned tasks still submit without paying.
  const formPrice = form.fixed_price.trim() === "" ? null : Number(form.fixed_price);
  const hourlyForm = !editingTask && form.pricing_type === "hourly";
  const payFirst = !editingTask && !hourlyForm;
  // Clients see their open (live) tasks first; workers see the filtered open feed.
  const visibleTasks = isClient ? [...tasks].sort((a, b) => Number(b.id === focusTaskId) - Number(a.id === focusTaskId) || Number(b.status === 'open') - Number(a.status === 'open')) : tasks.filter(t => negotiations.some(n => n.task_id === t.id && n.status === 'active'));
  const requestedTab = searchParams.get('tab');
  const workspaceTab = requestedTab === 'activity' || requestedTab === 'overdue' || ((requestedTab === 'completed' || requestedTab === 'closed') && isClient) || (requestedTab === 'favorites' && isClient && isPro) || (requestedTab === 'workers' && isClient && isPro) ? requestedTab : 'tasks';
  // The task lists share one tab body, with closed tasks separate from ongoing work.
  const listTab = workspaceTab === 'completed' || workspaceTab === 'closed' || workspaceTab === 'overdue' ? workspaceTab : 'tasks';
  // A worker's task stays in Ongoing after it is submitted, until the client approves it; only late unsubmitted work leaves.
  const { ongoing: workerOngoing, overdue: workerOverdue } = splitWorkerTasks(myLocked, mySubmitted);
  const gridTasks = !isClient && listTab === 'overdue' ? [] : visibleTasks;
  const overdueCount = isClient ? (listTab === 'overdue' ? 0 : unreadOverdueIds.split(',').filter(Boolean).length) : workerOverdue.length;
  // Client's My Tasks: work still in motion first, finished work second, withdrawn or removed tasks last (only when there are any).
  const taskGroups: { title: string | null; note: string; empty: string; tasks: Task[] }[] = isClient ? [
    { title: "Ongoing tasks", note: "Tasks that are open, being worked on, or waiting on a review or decision.", empty: "No ongoing tasks right now.", tasks: visibleTasks.filter(t => clientTaskGroup(t.status) === "ongoing" && !isOverdueTask(t)) },
    { title: "Expired and overdue tasks", note: "Tasks whose deadline or work time passed before the work was delivered.", empty: "No expired or overdue tasks.", tasks: visibleTasks.filter(t => isOverdueTask(t)) },
    { title: "Completed tasks", note: "Tasks you approved, or that were settled after a dispute.", empty: "No completed tasks yet.", tasks: visibleTasks.filter(t => clientTaskGroup(t.status) === "completed") },
    { title: "Closed tasks", note: "Tasks that were cancelled, declined or removed.", empty: "No closed tasks yet.", tasks: visibleTasks.filter(t => clientTaskGroup(t.status) === "closed" && !isOverdueTask(t)) },
  ].filter(g => listTab === 'completed' ? g.title === "Completed tasks" : listTab === 'overdue' ? g.title === "Expired and overdue tasks" : listTab === 'closed' ? g.title === "Closed tasks" : g.title === "Ongoing tasks") : [{ title: null, note: "", empty: "", tasks: gridTasks }];
  const displayedTaskCount = taskGroups.reduce((count, group) => count + group.tasks.length, 0);
  const activityCount = negotiations.filter(n => n.status === 'active').length + (isClient ? tasks.filter(t => t.status === 'submitted').length : myApproved.filter(t => !ratedTaskIds.has(t.id)).length);

  const decideInterest = async () => {
    if (!decision) return;
    const { id, taskId, accept } = decision;
    setDecision(null); setDecisionBusy(true);
    const { error } = await supabase.rpc("decide_task_negotiation", { _negotiation_id: id, _accept: accept });
    setDecisionBusy(false);
    if (error) { toast({ variant: "destructive", title: accept ? "The professional could not be accepted" : "The professional could not be declined", description: error.message }); return; }
    toast({ title: accept ? "Professional accepted" : "Professional declined", description: accept ? "The task is locked to them and the work timer has started." : "Other professionals can still send their interest." });
    if (accept) setFocusTaskId(taskId);
    await loadTasks();
  };

  const shortcut = taskShortcut(isClient, isClient ? tasks : workerOngoing, projects.data ?? {}) ??
    (pending && { text: pending.title, action: "Review agreement", to: agreementHref(pending.task_id) });
  const clientReviewSection = isClient && tasks.some((t) => t.status === "submitted") && (
          <div className="mt-8">
            <h2 className="text-xl font-semibold">Awaiting your review</h2>
            <div className="mt-4 grid gap-4">
              {tasks.filter((t) => t.status === "submitted").map((task) => {
                const sub = submissionsByTask[task.id];
                return (
                  <article key={task.id} id={"submission-" + task.id} tabIndex={-1} className="min-w-0 space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-semibold">{task.title}</h3>
                      <Badge variant="outline">{task.category}</Badge>
                      <TaskStatusBadge status={task.status} />
                      <span className="font-semibold tabular-nums sm:ml-auto">{isHourly(task) ? `${money(Number(task.hourly_rate))}/hr` : money(task.price)}</span>
                    </div>
                    {isHourly(task) && <HourlyReview task={task} />}
                    {sub ? (
                      <div className="space-y-2 text-sm">
                        <p className="text-xs text-muted-foreground">Submitted {formatDateTime(sub.submitted_at)}</p>
                        {!isHourly(task) && <p className="rounded-md border border-primary/40 bg-primary/10 p-3 text-sm">Review by <span className="font-semibold">{formatDateTime(autoApproveAt(sub.submitted_at))}</span>. After that the work is approved automatically, the worker is paid, and no further revisions or disputes are possible.</p>}
                        {sub.deliverable_text && <p className="whitespace-pre-wrap break-words">{sub.deliverable_text}</p>}
                        {sub.deliverable_url && /^https?:\/\//i.test(sub.deliverable_url) && (
                          <a href={sub.deliverable_url} target="_blank" rel="noopener noreferrer" className="block break-all text-primary underline">{sub.deliverable_url}</a>
                        )}
                        {sub.deliverable_file_path && (
                          <Button variant="outline" size="sm" onClick={() => { if (sub.deliverable_file_path) void openFile(sub.deliverable_file_path); }}>
                            <FileText aria-hidden="true" /> Open attached file
                          </Button>
                        )}
                      </div>
                    ) : <p className="text-sm text-muted-foreground">Submission details unavailable.</p>}
                    <div className="flex flex-wrap gap-2">
                      {!isHourly(task) && !task.hours_approved_at && <Button size="sm" disabled={reviewBusy === task.id} onClick={() => setApprovalTask(task)}><CheckCircle2 aria-hidden="true" /> {isHourly(task) ? "Approve hours" : "Approve"}</Button>}
                      {!isHourly(task) && !task.hours_approved_at && <Button size="sm" variant="outline" disabled={reviewBusy === task.id} onClick={() => { setReviewError(""); setReviewComment(""); setReviewing({ task, action: "revision" }); }}><RotateCcw aria-hidden="true" /> Request Revision</Button>}
                      {!isHourly(task) && <Button size="sm" variant="destructive" disabled={reviewBusy === task.id} onClick={() => { setReviewError(""); setReviewComment(""); setReviewing({ task, action: "dispute" }); }}><Flag aria-hidden="true" /> Dispute</Button>}
                      <Button size="sm" onClick={() => setChatTask(task)}><ClipboardList aria-hidden="true" />{task.worker_revision_proposal ? "Professional proposes changes" : "Professional details"}<TaskMessageBadge taskId={task.id} /></Button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        );

  return (
    <main className="workspace-theme min-h-screen bg-background text-foreground">
      <AppHeader />

      <section className="container px-6 pb-16 pt-10 sm:pt-14">
        <div className="flex flex-col justify-between gap-6 border-b border-border pb-7 sm:flex-row sm:items-end">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase text-primary">{isClient ? "Client workspace" : "Professional workspace"}</p>
            {!toolsOnly && <PayoutSetupNotice />}
            <div className="flex flex-wrap items-center gap-3"><h1 className="text-3xl sm:text-4xl">{toolsOnly ? 'Client Tools' : 'My Tasks'}</h1><FoundingBadge userId={user?.id} />{!isClient && workerWhopApproved(profile) && <Badge className="gap-1"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Whop verified</Badge>}{isClient && <span className="flex flex-wrap items-center gap-2"><Badge variant={isPro ? 'default' : 'outline'}>{isPro ? 'Pro plan' : 'Free plan'}</Badge>{!toolsOnly && <span className="text-sm text-muted-foreground">Unlimited task posts</span>}{!isPro && <Button asChild variant="outline" size="sm"><Link to="/upgrade">View Pro options</Link></Button>}</span>}</div>
            {!toolsOnly && <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              {isClient ? "Keep your posted work and deadlines together." : "The tasks you chose and the tasks you are working on. Find new tasks on Home and in Dashtask."}
            </p>}
          </div>
          {isClient && !toolsOnly && (
            <div className="flex flex-wrap items-center gap-3">
              <Button className="edge-glow" disabled={!postingAllowed} onClick={() => { setEditingTask(null); setForm(emptyTaskForm); setFormError(""); setCreateOpen(true); }}>
                <Plus aria-hidden="true" /> Post a task
              </Button>
            </div>
          )}
        </div>

        {isClient && !toolsOnly && !isPro && <div className="mt-6"><HomeProPromotion /></div>}
        {!toolsOnly && <HourlyItems />}
        {!isClient && <section className="border-b border-border py-5"><p className="text-sm text-muted-foreground">Your selected and ongoing tasks</p></section>}
        {isClient && !toolsOnly && <div className="mt-6"><ComingSoonRoadmap highValueEnabled={highValueEnabled} role="client" /></div>}
        {toolsOnly ? <>
          {!toolValue ? <ClientTools /> : <div className="pt-6">
            <Button variant="outline" onClick={() => setSearchParams({}, { replace: true })}>Back to Client Tools</Button>
            {toolValue === 'activity' ? <ActivityCentre onOpenTask={openHistoryTask} /> : toolValue === 'drafts' ? <TaskDrafts onUse={c => openToolConfiguration(c)} /> : toolValue === 'preferred' ? isPro ? <PreferredWorkers onStart={workerId => { setEditingTask(null); setForm({ ...emptyTaskForm, preferredWorkerId: workerId }); setFormError(''); setCreateOpen(true); }} /> : <ProToolLocked name="Preferred Professionals" /> : activeTool ? !isPro ? <ProToolLocked name={toolNames[activeTool]} /> : activeTool === 'templates' ? <TaskTemplates onUse={openToolConfiguration} /> : activeTool === 'recurring' ? <RecurringTasks onReview={(c, id) => openToolConfiguration(c, id)} /> : <SpendingInsights /> : <ClientTools />}
          </div>}
        </> : <Tabs value={workspaceTab} onValueChange={setWorkspaceTab}>
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            {backToConnecting && <Link className="inline-flex items-center gap-1 text-primary" to={backToConnecting}><ArrowLeft className="h-4 w-4" />Back to Connecting</Link>}
            {connecting.enabled && <Link className="inline-flex items-center gap-1 text-primary hover:underline" to="/connecting?view=history"><History className="h-4 w-4" />Project history</Link>}
          </div>
          {shortcut && workspaceTab === "tasks" && <Link to={shortcut.to} className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
            <span className="min-w-0 break-words">{shortcut.text}</span>
            <span className="font-medium text-primary">{shortcut.action} →</span>
          </Link>}
          <TabsList className="mt-6 h-auto flex-wrap"><TabsTrigger value="tasks">Ongoing tasks</TabsTrigger>{isClient && <TabsTrigger value="completed">Completed tasks</TabsTrigger>}{isClient && <TabsTrigger value="closed">Closed tasks</TabsTrigger>}<TabsTrigger value="overdue">Expired / Overdue{overdueCount > 0 && <Badge variant="destructive" className="ml-2">{overdueCount}</Badge>}</TabsTrigger><TabsTrigger value="activity">{isClient ? 'Activity' : 'My Work'}{activityCount > 0 && <Badge className="ml-2">{activityCount}</Badge>}</TabsTrigger>{isClient && isPro && <TabsTrigger value="favorites">Favourites</TabsTrigger>}{isClient && isPro && <TabsTrigger value="workers">Browse Rated Professionals</TabsTrigger>}</TabsList>
          {isClient && isPro && <TabsContent value="favorites"><FavoriteWorkers /></TabsContent>}
          {isClient && isPro && <TabsContent value="workers"><BrowseRatedWorkers tasks={projects.data ? tasks.filter(t => !projects.data[t.id]) : []} onSelected={async selected => { toast({ title: 'Agreement sent', description: `Once you and the professional both agree, "${selected.title}" locks and the timer starts.` }); await loadTasks(); setWorkspaceTab('tasks'); }} /></TabsContent>}
          <TabsContent value={listTab}>
        {projects.isError && <p role="alert">Applications could not be loaded. Please refresh.</p>}
        {!isClient && listTab === 'tasks' && projects.data && <MyApplications projects={projects.data} />}
        {listTab === 'tasks' && clientReviewSection}
        {listTab === 'tasks' && !shortcut && activityCount > 0 && <Alert className="mt-6"><AlertDescription className="flex flex-wrap items-center justify-between gap-3"><span>{activityCount} {activityCount === 1 ? 'item needs' : 'items need'} your attention.</span><Button size="sm" variant="outline" onClick={() => setWorkspaceTab('activity')}>{isClient ? 'Open Activity' : 'Open My Work'}</Button></AlertDescription></Alert>}
        {isClient && listTab === 'tasks' && <PaymentDue tasks={tasks} onChanged={() => void loadTasks()} />}
        {/* Submitted work stays in "Ongoing tasks" until the client approves it; late unsubmitted work has its own tab. */}
        {!isClient && (listTab === 'overdue' ? [true] : [false]).map(late => { const list = late ? workerOverdue : workerOngoing; return list.length > 0 && (
          <div key={late ? "overdue" : "ongoing"} className="mt-8">
            <h2 className="text-xl font-semibold">{late ? "Overdue tasks" : "Ongoing tasks"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{late ? "The work time on these tasks has passed. Submit the work as soon as you can." : "Tasks you are working on and work waiting for the client's review. A task stays here until the client approves it and your earnings are released."}</p>
            <div className="mt-4 grid gap-4">
              {list.map((task) => (
                <article key={task.id} className="grid min-w-0 gap-4 rounded-lg border border-border bg-card p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:p-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="break-words font-semibold">{task.title}</h3>
                      <Badge variant="outline">{task.category}</Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3"><TaskStatusBadge status={task.status} />{isOverdueTask(task) && <Badge variant="destructive">{overdueTag(task)}</Badge>}<p className="text-sm font-semibold tabular-nums">{isHourly(task) ? (task.status === "submitted" ? `${formatHours(Number(task.hours_worked ?? 0))} · ${money(hourlyAmount(Number(task.hourly_rate), Number(task.hours_worked ?? 0)))}` : hourlyLabel(task)) : money(task.price)}</p></div>
                    {isHourly(task) && task.status === "locked" && <div className="mt-3"><HourlyWorkspace taskId={task.id} /></div>}
                    {task.status === "submitted" && submissionsByTask[task.id] && (isHourly(task)
                      ? <p className="mt-3 rounded-md bg-muted/50 p-3 text-sm">Submitted {formatDateTime(submissionsByTask[task.id].submitted_at)} · {task.hours_approved_at ? "the client approved your hours and the payment is being collected. Your earnings are added once it is confirmed." : "waiting for the client to approve your hours. Hourly tasks are not approved automatically."}</p>
                      : <p className="mt-3 rounded-md bg-muted/50 p-3 text-sm">Submitted {formatDateTime(submissionsByTask[task.id].submitted_at)} · waiting for the client's review. Approved automatically on {formatDateTime(autoApproveAt(submissionsByTask[task.id].submitted_at))} if the client does not review it first.</p>)}
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{task.description}</p>
                    {task.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{task.tags.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}</div>}
                    <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{task.deadline ? `Deadline ${formatDate(task.deadline)}` : "No deadline"}</p>
                    <div className="mt-3 flex flex-wrap gap-2"><ClientProfileButton clientId={task.client_id} taskId={task.id} /><WorkerDisputeButton taskId={task.id} taskTitle={task.title} onDone={() => void loadTasks()} /></div>
                    <div className="mt-3"><ClientPresenceLine row={clientPresence[task.id]} /></div>
                    {task.revision_note && (
                      <p id={"feedback-" + task.id} tabIndex={-1} className="mt-2 whitespace-pre-wrap break-words rounded-md border border-border bg-muted/40 p-3 text-sm"><span className="font-medium">{task.rejected_at ? "Work rejected — redo and submit again:" : "Revision requested:"}</span> {task.revision_note}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-4 sm:justify-end">
                    {task.status === "locked" && !isHourly(task) && task.lock_expires_at && <span className="flex flex-col items-end gap-0.5"><Countdown expiresAt={workTimerEnd(task.lock_expires_at, task.deadline, Boolean(task.revision_note)) ?? task.lock_expires_at} onExpire={() => void loadTasks(true)} />{task.locked_at && <span className="text-xs text-muted-foreground">Started {formatDateTime(task.locked_at)}</span>}</span>}
                    <Button size="sm" variant="outline" onClick={() => openTaskDetails(task)}><History aria-hidden="true" />Timeline</Button>
                    <Button size="sm" variant="outline" onClick={() => { setChatTask(task); setWorkspaceNoChat(false); setSearchParams(prev => { const next = new URLSearchParams(prev); next.set('panel', 'messages'); return next; }, { replace: true }); }}>Messages<TaskMessageBadge taskId={task.id} /></Button>
                    {task.status === "locked" && !isHourly(task) && <Button size="sm" onClick={() => { setSubmitError(""); setSubmitHours(""); setSubmitTask(task); }}>
                      <Send aria-hidden="true" /> Submit Work
                    </Button>}
                  </div>
                  <TaskProgressTrack viewer="worker" taskStatus={task.status} pricingType={task.pricing_type} phases={phaseOverview.data?.[task.id]} onOpen={() => openTaskProgress(task)} />
                </article>
              ))}
            </div>
          </div>
        ); })}
        {isClient ? displayedTaskCount > 0 && <div className="mt-8 flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground" aria-live="polite">{tasksLoading ? "Loading tasks…" : `${displayedTaskCount} ${displayedTaskCount === 1 ? "task" : "tasks"}`}</p>
        </div> : gridTasks.length > 0 && <div className="mt-8"><h2 className="text-xl font-semibold">Selected tasks</h2><p className="mt-1 text-sm text-muted-foreground">Tasks you said you are interested in, waiting for the client to accept.</p></div>}

        {tasksError && (
          <Alert variant="destructive" className="mt-5">
            <AlertDescription>{professionalWording(tasksError)}</AlertDescription>
          </Alert>
        )}

        {tasksLoading ? (
          <div className="flex min-h-56 items-center justify-center border-y border-border text-muted-foreground">
            <LoaderCircle className="mr-2 h-5 w-5 animate-spin" aria-hidden="true" /> Loading tasks
          </div>
        ) : (isClient ? displayedTaskCount > 0 : gridTasks.length > 0) ? (
          <div className="mt-4 grid gap-10">
            {taskGroups.map((group) => (
            <section key={group.title ?? "tasks"} aria-label={group.title ?? "Tasks"}>
            {group.title && <div className="flex flex-wrap items-baseline gap-3"><h2 className="text-xl font-semibold">{group.title}</h2><p className="text-sm tabular-nums text-muted-foreground">{group.tasks.length}</p></div>}
            {group.title && <p className="mt-1 text-sm text-muted-foreground">{group.tasks.length ? group.note : group.empty}</p>}
            <div className="mt-4 grid gap-4">
            {group.tasks.map((task) => (
              <article key={task.id} id={`task-${task.id}`} className={`grid min-w-0 scroll-mt-24 gap-5 rounded-lg border bg-card p-5 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-start sm:p-6 ${task.id === focusTaskId ? "border-primary ring-2 ring-primary/30" : "border-border"}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="break-words text-lg font-semibold">{task.title}</h2>
                    <TaskStatusBadge status={task.status} />
                    {isOverdueTask(task) && <Badge variant="destructive">{overdueTag(task)}</Badge>}
                    {projects.data?.[task.id] ? <HiringBadges call={projects.data[task.id].call} /> : planConfig && isHighValue(task.approved_price, planConfig) && <Badge variant="outline">High-value</Badge>}
                    <Badge variant="outline">{task.category}</Badge>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-muted-foreground">{task.description}</p>
                  {task.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{task.tags.map(tag => <Badge key={tag} variant="outline">{tag}</Badge>)}</div>}
                  {isClient && task.status === "taken_down" && task.taken_down_reason && <p className="mt-3 whitespace-pre-wrap break-words border-l-2 border-destructive pl-3 text-sm"><span className="font-semibold">{task.expired_at ? "Post expired:" : "Removed by admin:"}</span> {task.taken_down_reason}</p>}
                  {isClient && task.pricing_review_comment && <p className="mt-3 whitespace-pre-wrap break-words border-l-2 border-primary pl-3 text-sm"><span className="font-semibold">{task.status === "declined" ? "Decline reason" : "Pricing review comment"}:</span> {task.pricing_review_comment}</p>}
                  {isClient && task.locked_by && badges[task.locked_by] && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      Professional: {badges[task.locked_by].name}
                      <Badge variant="outline"><Star className="mr-1 h-3 w-3 fill-primary text-primary" aria-hidden="true" />{badges[task.locked_by].rating_avg.toFixed(1)}</Badge>
                      {badges[task.locked_by].verified && <Badge><ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />Verified</Badge>}
                    </div>
                  )}
                  {isClient && task.status === "approved" && task.locked_by && !ratedTaskIds.has(task.id) && (
                    <RatingForm taskId={task.id} raterId={user.id} rateeId={task.locked_by} rateeLabel="the professional" onDone={() => void loadTasks()} />
                  )}
                  {isClient && projects.data?.[task.id]?.owner && ["open", "agreement_pending"].includes(task.status) &&
                    <Applicants id={task.id} project={projects.data[task.id]} refresh={() => void loadTasks()} />}
                  {isClient && projects.data && !projects.data[task.id] && isPro && task.status === 'open' && !task.locked_by && task.preferred_worker_id && <div className="mt-4 space-y-3"><WorkerProfileSummary workerId={task.preferred_worker_id} label="Preferred professional" /><Button size="sm" variant="outline" disabled={decisionBusy} onClick={async () => { if (!task.preferred_worker_id) return; setDecisionBusy(true); const { error } = await supabase.rpc('select_rated_worker', { _task_id: task.id, _worker_id: task.preferred_worker_id }); setDecisionBusy(false); if (error) toast({ variant: 'destructive', title: 'Professional could not be invited', description: error.message }); else { toast({ title: 'Professional invitation sent' }); await loadTasks(); } }}>Invite preferred professional</Button></div>}
                  {isClient && task.status === "scheduling_open" && <ClientSlotsEditor taskId={task.id} />}
                  {/* Before a worker is accepted, each interested worker is accepted or declined right on the post; their name opens their profile. */}
                  {isClient && !task.locked_by && task.status === "open" && negotiations.filter(n => n.task_id === task.id && n.status === "active").map(n => (
                    <div key={n.id} className="mt-4 border-t border-border pt-3">
                      <p className="break-words text-xs text-muted-foreground">Interested professional: <Link to={`/workers/${n.worker_id}`} className="font-medium text-primary underline-offset-4 hover:underline">{n.worker_name}</Link></p>
                      <div className="mt-2 flex flex-wrap gap-2"><Button size="sm" disabled={decisionBusy} onClick={() => setDecision({ id: n.id, taskId: task.id, worker: n.worker_name, title: task.title, accept: true })}><CheckCircle2 aria-hidden="true" />Accept</Button><Button size="sm" variant="outline" disabled={decisionBusy} onClick={() => setDecision({ id: n.id, taskId: task.id, worker: n.worker_name, title: task.title, accept: false })}>Decline</Button><ReportUserButton danger label="Report professional" userId={n.worker_id} userName={n.worker_name} targetRole="worker" taskId={task.id} /></div>
                    </div>
                  ))}
                  <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {task.deadline ? `Deadline ${formatDate(task.deadline)}` : isClient ? `Posted ${formatDate(task.created_at)}` : "No deadline"}
                  </p>
                </div>
                <div className="border-t border-border pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0 sm:text-right">
                  <p className="text-xs uppercase text-muted-foreground">{isHourly(task) ? (task.hours_approved_at ? "Approved hours" : "Hourly rate") : task.approved_price !== null ? "Approved price" : task.min_price !== null ? (task.min_price === task.max_price ? "Fixed price" : "Budget range") : "Budget"}</p>
                  <p className="mt-1 break-words text-xl font-semibold tabular-nums">{isHourly(task) && !task.hours_approved_at ? hourlyLabel(task) : task.min_price !== null && task.max_price !== null && task.approved_price === null ? (task.min_price === task.max_price ? money(task.max_price) : `${money(task.min_price)} – ${money(task.max_price)}`) : task.approved_price === null && task.status === "scheduling_open" ? "Set after call" : money(task.approved_price ?? task.price)}</p>
                  {isClient && isHourly(task) && !task.hours_approved_at && <p className="mt-2 text-xs text-muted-foreground">No charge yet. Highest possible charge {money(Number(task.price) + marketplaceFee(Number(task.price)))} including the service fee.</p>}
                  {isClient && isHourly(task) && task.status === "locked" && <div className="mt-3 text-left"><HourlyTimer taskId={task.id} canControl={false} /></div>}
                  {isClient && task.status === "open" && !task.locked_by && postExpiresAt(task) && <div className="mt-3"><p className="text-xs text-muted-foreground">Time left to claim listing</p><PostExpiryCountdown expiresAt={postExpiresAt(task)!} onExpire={() => void loadTasks(true)} /></div>}
                  {isClient && task.approved_price !== null && (!isHourly(task) || task.hours_approved_at) && <p className="mt-2 text-xs text-muted-foreground">Client fee {money(marketplaceFee(task.approved_price))} · Total {money(task.approved_price + marketplaceFee(task.approved_price) + Number(task.protection_fee ?? 0))}</p>}
                  {isClient && <TaskClientActions hiring={!!projects.data?.[task.id] && !task.locked_by} task={task} onChanged={() => void loadTasks()} />}
                  {isClient && task.status === "open" && !task.preferred_worker_id && <div className="mt-4 max-w-xl"><TaskPublicToggle taskId={task.id} title={task.title} compact /></div>}
                  {isClient && task.status === "needs_client_revision" && <Button className="mt-4" size="sm" variant="outline" disabled={!postingAllowed} onClick={() => { setEditingTask(task); setForm({ ...emptyTaskForm, title: task.title, description: task.description, category: task.category as TaskCategory, fixed_price: String(task.max_price ?? ""), deadline: toDeadlineInput(task.deadline), tags: task.tags, urgent: task.urgent }); setFormError(""); setCreateOpen(true); }}>Edit and resubmit</Button>}
                  {isClient && (!projects.data?.[task.id] || task.locked_by) && clientTaskGroup(task.status) === "ongoing" && <div className="mt-4 flex flex-wrap gap-2 sm:justify-end"><Button size="sm" onClick={() => setChatTask(task)}><ClipboardList aria-hidden="true" />Review professional<TaskMessageBadge taskId={task.id} /></Button></div>}
                  {isClient && clientTaskGroup(task.status) === "ongoing" && task.locked_by && <div className="mt-2 flex flex-wrap gap-2 sm:justify-end"><ReportUserButton danger label="Report professional" userId={task.locked_by} userName="worker" targetRole="worker" taskId={task.id} /></div>}
                  {isClient && task.locked_by && clientTaskGroup(task.status) === "completed" && <div className="mt-4 flex flex-wrap gap-2 sm:justify-end"><Button size="sm" variant="outline" onClick={() => openTaskDetails(task)}><FileText aria-hidden="true" />Task details</Button></div>}
                  {task.status === "disputed" && (isClient || task.locked_by === user.id) && <DisputeEvidenceLinks taskId={task.id} canAdd />}
                  {isClient && task.locked_by && clientTaskGroup(task.status) !== "ongoing" && <div className="mt-2"><ReportUserButton userId={task.locked_by} userName="worker" targetRole="worker" taskId={task.id} /></div>}
                  {!isClient && task.locked_by === user.id && <div className="mt-2"><ReportUserButton userId={task.client_id} userName="client" targetRole="client" taskId={task.id} /></div>}
                  {isClient && !isHourly(task) && task.lock_expires_at && task.status === 'locked' && <div className="mt-3"><p className="text-xs text-muted-foreground">Work timer{task.locked_at ? ` · started ${formatDateTime(task.locked_at)}` : ""}</p><Countdown expiresAt={workTimerEnd(task.lock_expires_at, task.deadline, Boolean(task.revision_note)) ?? task.lock_expires_at} onExpire={() => void loadTasks(true)} /></div>}
                  {!isClient && <p className="mt-2 text-xs text-muted-foreground">Professional fee {money(marketplaceFee(task.price))} · Net earnings {money(Math.max(0, task.price - marketplaceFee(task.price)))}</p>}
                  {!isClient && negotiations.some(n => n.task_id === task.id && n.status === 'active') && <p className="mt-4 text-sm font-medium text-primary">Interest sent · awaiting client decision</p>}
                  {!isClient && negotiations.some(n => n.task_id === task.id && n.status === 'declined') && <p className="mt-4 text-sm text-muted-foreground">The client declined your interest in this task</p>}
                  {!isClient && <div className="mt-3 sm:flex sm:justify-end"><ClientPresenceLine row={clientPresence[task.id]} /></div>}
                  {!isClient && canExpressInterest(negotiations.some(n => n.task_id === task.id && n.status === 'active'), negotiations.some(n => n.task_id === task.id && n.status === 'declined')) && (
                    <Button className="mt-4 w-full" size="sm" onClick={() => { if (requirePayout()) setInterestTask(task); }} disabled={lockingTaskId !== null}>
                      <CheckCircle2 aria-hidden="true" />I'm Interested
                    </Button>
                  )}
                </div>
                {/* A task the worker asked for already shows the plan made at posting, one dot per phase. */}
                {isClient && clientTaskGroup(task.status) === "ongoing" && !isOverdueTask(task) && <TaskProgressTrack taskStatus={task.status} pricingType={task.pricing_type} phases={isUrgentTask(task) ? undefined : phaseOverview.data?.[task.id]} onOpen={() => openTaskProgress(task)} />}
                {!isClient && (isHourly(task) || (phaseOverview.data?.[task.id]?.length ?? 0) > 0) && <TaskProgressTrack viewer="worker" taskStatus={task.status} pricingType={task.pricing_type} phases={phaseOverview.data?.[task.id]} />}
              </article>
            ))}
            </div>
            </section>
            ))}
          </div>
        ) : !isClient && ((listTab === 'overdue' ? workerOverdue : workerOngoing).length > 0 ||
          (listTab === 'tasks' && Object.values(projects.data ?? {}).some(p => !p.owner))) ? null : (
          <div className="flex min-h-64 flex-col items-center justify-center border-y border-border py-12 text-center">
            {isClient ? <ClipboardList className="mb-4 h-8 w-8 text-primary" aria-hidden="true" /> : <Search className="mb-4 h-8 w-8 text-primary" aria-hidden="true" />}
            <h2 className="text-lg font-semibold">
              {listTab === 'overdue' ? "No expired or overdue tasks" : isClient ? workspaceTab === 'completed' ? "No completed tasks yet" : workspaceTab === 'closed' ? "No closed tasks yet." : "No ongoing tasks right now." : "No ongoing tasks yet"}
            </h2>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              {listTab === 'overdue' ? "Tasks whose deadline or work time has passed appear here." : isClient ? workspaceTab === 'completed' ? "Your completed tasks will appear here." : workspaceTab === 'closed' ? "Cancelled, declined or removed tasks will appear here." : "Open tasks and work awaiting completion or review will appear here." : "Tasks you choose and tasks you are working on appear here. Find new tasks on Home."}
            </p>
            {isClient && listTab === 'tasks' && <Button className="mt-5" disabled={!postingAllowed} onClick={() => { setEditingTask(null); setForm(emptyTaskForm); setFormError(""); setCreateOpen(true); }}><Plus aria-hidden="true" /> Post a task</Button>}
            {!isClient && listTab === 'tasks' && <Button asChild className="mt-5" variant="outline"><Link to="/home">Find tasks on Home</Link></Button>}
          </div>
        )}
          </TabsContent>
          <TabsContent value="activity">
        {clientReviewSection}
        {!isClient && myApproved.some((t) => !ratedTaskIds.has(t.id)) && (
          <div className="mt-8">
            <h2 className="text-xl font-semibold">Approved — rate your client</h2>
            <div className="mt-4 grid gap-4">
              {myApproved.filter((t) => !ratedTaskIds.has(t.id)).map((task) => (
                <article key={task.id} className="min-w-0 rounded-lg border border-border bg-card p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="break-words font-semibold">{task.title}</h3><TaskStatusBadge status={task.status} /></div>
                  <p className="mt-2 text-sm font-semibold tabular-nums">{money(task.price)}</p>
                  <Button size="sm" className="mt-3" onClick={() => setRatingClientTask(task)}><Star aria-hidden="true" />Rate the client</Button>
                </article>
              ))}
            </div>
          </div>
        )}
        <ProjectAgreements agreements={agreements} onChanged={() => void loadTasks()} />
        <ScheduledCallsPanel userId={user.id} role={role} refreshKey={tasks.length} onChanged={() => void loadTasks()} />
        {!isClient && <WorkerScheduledBoard canBook={canTakeWork} isPro={proPlan} onBooked={() => void loadTasks()} />}

        {(negotiations.length > 0 || negotiationError) && <section className="mt-8" aria-labelledby="worker-interest-title">
          <div className="flex flex-wrap items-baseline gap-3"><h2 id="worker-interest-title" className="text-xl font-semibold">Professional interest</h2><p className="text-sm tabular-nums text-muted-foreground">{negotiations.length}</p></div>
          <p className="mt-1 text-sm text-muted-foreground">{isClient ? "Professionals who asked to take your tasks. Look at each one, then accept or decline." : "Tasks you asked to take, and what the client decided."}</p>
          {negotiationError && <p role="alert" className="mt-3 text-sm text-destructive">{professionalWording(negotiationError)}</p>}
          <div className="mt-4 grid gap-4 lg:grid-cols-2">{negotiations.map(n => { const state = negotiationTaskState(n); const waiting = state === 'waiting'; const closed = state === 'closed'; return (
            <article key={n.id} className={`flex min-w-0 flex-col gap-4 rounded-lg border bg-card p-5 ${waiting ? "border-primary/50" : "border-border"}`}>
              <div className="flex items-start gap-3">
                {isClient && <UserAvatar name={n.worker_name} path={n.worker_avatar_url} className="h-11 w-11 flex-none" />}
                <div className="min-w-0 flex-1">
                  {isClient && <Link to={`/workers/${n.worker_id}`} className="break-words font-semibold underline-offset-4 hover:underline">{n.worker_name}</Link>}
                  <p className={isClient ? "mt-0.5 break-words text-sm text-muted-foreground" : "break-words font-semibold"}>{isClient ? <>wants to work on <span className="font-medium text-foreground">{n.title}</span></> : n.title}</p>
                </div>
                <Badge variant={waiting ? "default" : "outline"} className="flex-none">{waiting ? (isClient ? "Needs your decision" : "Waiting") : state === 'ongoing' ? "Ongoing" : state === 'completed' ? "Completed" : state === 'declined' ? "Declined" : "Closed"}</Badge>
              </div>
              <dl className="grid grid-cols-3 gap-3 border-y border-border py-3 text-sm">
                <div className="min-w-0"><dt className="text-xs text-muted-foreground">Task price</dt><dd className="mt-0.5 font-semibold tabular-nums">{money(n.price)}</dd></div>
                <div className="min-w-0"><dt className="text-xs text-muted-foreground">Deadline</dt><dd className="mt-0.5 font-medium">{n.deadline ? formatDate(n.deadline) : "None"}</dd></div>
                <div className="min-w-0"><dt className="text-xs text-muted-foreground">Interest sent</dt><dd className="mt-0.5 font-medium">{formatDate(n.started_at)}</dd></div>
              </dl>
              <p className="text-xs text-muted-foreground">{state === 'completed' ? "Project completed" : state === 'ongoing' ? (n.task_status === 'submitted' ? "Submitted — awaiting client approval" : "Project in progress") : closed ? (n.locked_by && n.locked_by !== n.worker_id ? "Another professional was chosen" : "This request is no longer active") : negotiationStatusLabel(n.status, isClient)}</p>
              {showNegotiationActions(n, isClient) && <div className="mt-auto flex flex-wrap gap-2">
                {isClient && waiting && <Button size="sm" disabled={decisionBusy} onClick={() => setDecision({ id: n.id, taskId: n.task_id, worker: n.worker_name, title: n.title, accept: true })}><CheckCircle2 aria-hidden="true" />Accept</Button>}
                {isClient && waiting && <Button size="sm" variant="outline" disabled={decisionBusy} onClick={() => setDecision({ id: n.id, taskId: n.task_id, worker: n.worker_name, title: n.title, accept: false })}>Decline</Button>}
                {isClient && <Button asChild size="sm" variant="ghost"><Link to={`/workers/${n.worker_id}`}>View profile</Link></Button>}
              </div>}
            </article>
          ); })}</div>
        </section>}

        {ratingClientTask && <ClientRatingDialog taskId={ratingClientTask.id} title={ratingClientTask.title} workerId={user.id} clientId={ratingClientTask.client_id} onRated={() => void loadTasks()} onClose={() => setRatingClientTask(null)} />}


        {role === "worker" && user && <div className="mt-8 border-t border-border pt-8"><WorkerReputation workerId={user.id} own /></div>}
          </TabsContent>
        </Tabs>}
        {approvalTask && <CompletionApproval hourly={isHourly(approvalTask) ? { rate: Number(approvalTask.hourly_rate), hours: Number(approvalTask.hours_worked ?? 0) } : undefined} taskId={approvalTask.id} title={approvalTask.title} workerId={approvalTask.locked_by} clientId={user.id} onClose={() => setApprovalTask(null)} onApproved={() => void loadTasks()} />}
      </section>

      <Dialog open={interestTask !== null} onOpenChange={open => { if (!open && !lockingTaskId) setInterestTask(null); }}>
        <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-lg">
          <DialogHeader><DialogTitle>Confirm your interest</DialogTitle><DialogDescription>Are you 100% sure you can complete this task as described and deliver it within the deadline?</DialogDescription></DialogHeader>
          {interestTask && <div className="max-h-[50vh] overflow-y-auto"><TaskPublicPlan taskId={interestTask.id} /></div>}
          <DialogFooter><Button variant="outline" disabled={lockingTaskId !== null} onClick={() => setInterestTask(null)}>No</Button><Button disabled={lockingTaskId !== null} onClick={() => { if (interestTask) void handleInterest(interestTask.id); }}>{lockingTaskId ? 'Starting…' : 'Yes'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={selectedNegotiationId !== null} onOpenChange={open => { if (!open) { setSelectedNegotiationId(null); setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('negotiation'); next.delete('task'); next.delete('panel'); return next; }, { replace: true }); } }}>
        <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-2xl">
          <DialogHeader><DialogTitle>{selectedNegotiation?.title ?? 'Professional interest'}</DialogTitle><DialogDescription>{selectedNegotiation?.client_id === user.id ? 'Review this professional, then accept or decline.' : 'Your request and conversation with the client.'}</DialogDescription></DialogHeader>
          {selectedNegotiation && <NegotiationPanel negotiation={selectedNegotiation} userId={user.id} onChanged={loadTasks} onAccepted={taskId => { setSelectedNegotiationId(null); setFocusTaskId(taskId); setWorkspaceTab('tasks'); toast({ title: "Professional accepted", description: "The task is locked to them and the work timer has started." }); }} />}
        </DialogContent>
      </Dialog>

      <Dialog open={chatTask !== null} onOpenChange={open => {
        if (open) return;
        setChatTask(null);
        setWorkspaceNoChat(false);
        // Clear the task panel only on close, never when a tab changes.
        setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete("panel"); next.delete("task"); next.delete('negotiation'); next.delete('fromConnecting'); return next; }, { replace: true });
      }}>
        <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-2xl">
          <DialogHeader><DialogTitle>{chatTask?.title}</DialogTitle><DialogDescription>{chatTask ? formatStatus(chatTask.status) : "Task"}</DialogDescription></DialogHeader>
          {backToConnecting && <Button asChild variant="ghost" size="sm" className="w-fit"><Link to={backToConnecting}><ArrowLeft aria-hidden="true" />Back to Connecting</Link></Button>}
          {chatTask && <TaskWorkspaceTabs task={chatTask} userId={user.id} hideMessages={workspaceNoChat} workers={isClient && clientTaskGroup(chatTask.status) === "ongoing" ? (chatTask.locked_by ? [chatTask.locked_by] : negotiations.filter(n => n.task_id === chatTask.id && n.status === "active").map(n => n.worker_id)) : undefined} onChanged={() => void loadTasks()} />}
        </DialogContent>
      </Dialog>
      <Dialog open={createOpen} onOpenChange={open => { if (open) setCreateOpen(true); else closeTaskForm(); }}>
        <DialogContent className="workspace-theme max-h-[90vh] overflow-y-auto border-border bg-card text-card-foreground sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingTask ? "Edit and resubmit task" : "Post a task"}</DialogTitle>
            <DialogDescription>{editingTask ? "Update the task details and send it again." : hourlyForm ? "Share the task details, your hourly rate and the most hours you will pay for. Next you authorise your card, the task goes live, and you pay at the end for the hours you approve." : "Share the task details and your fixed USD price. Pay now and your task goes live as soon as the payment is confirmed."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-4">
            {form.preferredWorkerId && <WorkerProfileSummary workerId={form.preferredWorkerId} label={payFirst && requiresSelection(formPrice) ? "Preferred professional — application required" : "Preferred professional — invitation follows task review and payment"} />}
            {formError && <Alert variant="destructive"><AlertDescription>{professionalWording(formError)}</AlertDescription></Alert>}
            {!editingTask && isPro && <SavedTemplatePicker onPick={c => setForm({ ...emptyTaskForm, ...c, preferredWorkerId: form.preferredWorkerId })} />}
            <div className="space-y-2">
              <Label htmlFor="task-title">Task title</Label>
              <Input id="task-title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} required maxLength={140} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-description">Description</Label>
              <Textarea id="task-description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required maxLength={5000} rows={4} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="task-category">Category</Label>
                <Select value={form.category} onValueChange={(value) => setForm({ ...form, category: value as TaskCategory })}>
                  <SelectTrigger id="task-category" aria-label="Task category" aria-required="true">
                    <SelectValue placeholder="Choose a category" />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_CATEGORIES.map((category) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <TaskTagsInput value={form.tags} onChange={tags => setForm({ ...form, tags })} suggestions={suggestTags(form, form.tags)} context={[form.category, form.title, form.description].filter(Boolean).join(". ")} />
            {!editingTask && <div className="space-y-2" role="radiogroup" aria-label="How you pay">
              <Label>How you pay</Label>
              <div className="grid grid-cols-2 gap-2">
                {(["fixed", "hourly"] as const).map(kind => <Button key={kind} type="button" role="radio" aria-checked={form.pricing_type === kind} variant={form.pricing_type === kind ? "default" : "outline"} onClick={() => setForm({ ...form, pricing_type: kind })}>{kind === "fixed" ? "Fixed price" : "Hourly price"}</Button>)}
              </div>
            </div>}
            {hourlyForm ? <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="task-hourly-rate">Hourly rate (USD)</Label><CurrencyInput id="task-hourly-rate" min="4" value={form.hourly_rate} onChange={e => setForm({ ...form, hourly_rate: e.target.value })} /></div>
                <div className="space-y-2"><Label htmlFor="task-max-hours">Maximum billable hours</Label><Input id="task-max-hours" type="number" inputMode="decimal" min="0.25" step="0.25" value={form.max_hours} onChange={e => setForm({ ...form, max_hours: e.target.value })} /></div>
              </div>
              <p className="text-xs text-muted-foreground" aria-live="polite">Hourly tasks are posted in Dashtask automatically. Start, Pause and Resume track billable time. The cap and Deliver by deadline stop billing. No milestone plan and no payment now. Your card is only authorised; at the end you approve the hours the professional reports (their work timer is shown beside them) and the card is charged for those hours. The professional can never bill more than your maximum.</p>
              {!hourlyOfferError(form.hourly_rate, form.max_hours) && <p className="rounded-md bg-muted/50 p-3 text-sm">Maximum client total: <span className="font-semibold tabular-nums">{money(hourlyAmount(Number(form.hourly_rate), Number(form.max_hours)) + marketplaceFee(hourlyAmount(Number(form.hourly_rate), Number(form.max_hours))))}</span> ({money(hourlyAmount(Number(form.hourly_rate), Number(form.max_hours)))} labour + {money(marketplaceFee(hourlyAmount(Number(form.hourly_rate), Number(form.max_hours))))} service fee). Maximum client total above; you pay only approved hours.</p>}
            </> : <>
            <div className="space-y-2"><Label htmlFor="task-fixed-price">Fixed price (USD, minimum {money(FIXED_PRICE_MIN)})</Label><CurrencyInput id="task-fixed-price" min={String(FIXED_PRICE_MIN)} value={form.fixed_price} onChange={e => setForm({ ...form, fixed_price: e.target.value })} /></div>
            {payFirst && requiresSelection(formPrice) && <div className="space-y-3 rounded-md border p-4 text-sm">
              <p>Professionals apply at your posted price. You choose who to hire.</p>
              <label className="flex items-center gap-2 font-medium">
                <Checkbox checked={requireCall} onCheckedChange={v => setRequireCall(v === true)} />
                Require a call before hiring
              </label>
              {requireCall && <div className="space-y-2">
                <Label htmlFor="calendar-link">Calendar booking link</Label>
                <Input required type="url" id="calendar-link" aria-describedby="booking-help" maxLength={2048}
                  value={booking} onChange={e => setBooking(e.target.value)} placeholder="https://" />
                <p id="booking-help">Paste a booking page where shortlisted professionals can choose an available time.</p>
                <p className="text-muted-foreground">Use any meeting platform you prefer, including Google Meet or Zoom.</p>
              </div>}
            </div>}
            <p className="text-xs text-muted-foreground">Next, review your task details and any eligible milestone plan, then pay. The task goes live once payment is confirmed.</p>
            </>}
            {<div className="space-y-2">
              <Label htmlFor="task-deadline">{hourlyForm ? "Deliver by" : "Deadline"}</Label>
              <DateTimePicker id="task-deadline" value={form.deadline} minDate={new Date()} onChange={deadline => setForm({ ...form, deadline })} />
              <p className="text-xs text-muted-foreground">Timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
            </div>}
            {payFirst && !form.preferredWorkerId && <label className="flex items-start gap-3 rounded-md border border-border p-3 text-sm">
              <Checkbox checked={form.publicPreview !== false} onCheckedChange={v => setForm({ ...form, publicPreview: v === true })} className="mt-0.5" />
              <span><span className="font-medium">Show a public preview of this task</span><span className="mt-1 block text-xs text-muted-foreground">Visitors without an account see only the title, category, budget, deadline, your country and a short description with contact details removed. Your name is never shown, and they must register to express interest. You can switch this off at any time.</span></span>
            </label>}
            {payFirst && formPrice !== null && Number.isFinite(formPrice) && formPrice > 0 && <p className="rounded-md bg-muted/50 p-3 text-sm">You pay <span className="font-semibold tabular-nums">{money(formPrice + marketplaceFee(formPrice))}</span> now: {money(formPrice)} task price plus {money(marketplaceFee(formPrice))} service fee. The task is created and goes live once the payment is confirmed.</p>}
            {!payFirst && !editingTask && !hourlyForm && !profile.payment_method_on_file && <p className="text-sm text-muted-foreground">Add a payment method to post this task. Your card is saved securely through Whop and is not charged now; your details here are kept.</p>}
            <DialogFooter>
              {isClient && isPro && !editingTask && <Button type="button" variant="outline" disabled={savingTask} onClick={() => setSaveTemplateOpen(true)}>Save as Template</Button>}
              <Button type="button" variant="outline" onClick={closeTaskForm} disabled={savingTask}>Cancel</Button>
              {!payFirst && !editingTask && !hourlyForm && !profile.payment_method_on_file ? <AuthorizePaymentMethodButton onBeforeRedirect={() => sessionStorage.setItem(TASK_DRAFT_KEY, JSON.stringify(form))} /> : <Button type="submit" disabled={savingTask}>
                {savingTask ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : (payFirst || (hourlyForm && !form.cardAuthorized)) && <CreditCard aria-hidden="true" />}
                {savingTask ? (payFirst ? "Saving…" : hourlyForm ? (form.cardAuthorized ? "Confirming card and posting…" : "Opening card authorisation…") : "Submitting…") : payFirst ? "Proceed with milestones" : editingTask ? "Resubmit for review" : hourlyForm ? (form.cardAuthorized ? "Post hourly task" : "Authorise card") : "Post task"}
              </Button>}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {saveTemplateOpen && <SaveTemplateDialog configuration={form} onClose={() => setSaveTemplateOpen(false)} />}
      <AlertDialog open={decision !== null} onOpenChange={o => { if (!o) setDecision(null); }}>
        <AlertDialogContent className="workspace-theme border-border bg-card text-card-foreground">
          <AlertDialogHeader><AlertDialogTitle>{decision?.accept ? "Accept this professional?" : "Decline this professional?"}</AlertDialogTitle><AlertDialogDescription>{decision && (decision.accept ? `${decision.worker} will be assigned to "${decision.title}" and their work timer starts. Other interested professionals are told the task was taken.` : `${decision.worker} will be told you declined their interest in "${decision.title}". The task stays open for other professionals.`)}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Go back</AlertDialogCancel><AlertDialogAction onClick={() => void decideInterest()}>{decision?.accept ? "Yes, accept" : "Yes, decline"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={confirmCancelPost} onOpenChange={setConfirmCancelPost}>
        <AlertDialogContent className="workspace-theme border-border bg-card text-card-foreground">
          <AlertDialogHeader><AlertDialogTitle>Cancel this task?</AlertDialogTitle><AlertDialogDescription>The details you entered and the milestone plan will be discarded. Nothing has been charged and nothing was posted.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction onClick={() => { setForm(emptyTaskForm); setFormError(""); setCreateOpen(false); }}>Yes, cancel task</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <PostPlanReview postId={isClient ? searchParams.get('post') : null}
        onClose={() => setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('post'); return next; }, { replace: true })}
        onEdit={() => { setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('post'); return next; }, { replace: true }); setFormError(""); setCreateOpen(true); }} />
      <Dialog open={submitTask !== null} onOpenChange={(open) => { if (!open) setSubmitTask(null); }}>
        <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Submit work</DialogTitle>
            <DialogDescription>{submitTask?.title}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitWork} className="space-y-4">
            {submitError && <Alert variant="destructive"><AlertDescription>{professionalWording(submitError)}</AlertDescription></Alert>}
            {submitTask && isHourly(submitTask) && <div className="space-y-2">
              <Label htmlFor="submit-hours">Hours worked</Label>
              <Input id="submit-hours" type="number" inputMode="decimal" min="0.01" step="0.01" max={Number(submitTask.max_hours)} value={submitHours} onChange={(e) => setSubmitHours(e.target.value)} />
              <p className="text-xs text-muted-foreground">Your timer shows {formatHours(secondsToHours(trackedSeconds(submitTimer.data ?? [])))}. The client sees both and approves the hours before being charged. Maximum {formatHours(Number(submitTask.max_hours))} at {money(Number(submitTask.hourly_rate))}/hr.{" "}
                <button type="button" className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => setSubmitHours(String(Math.min(Number(submitTask.max_hours), secondsToHours(trackedSeconds(submitTimer.data ?? [])))))}>Use timer total</button></p>
            </div>}
            <div className="space-y-2">
              <Label htmlFor="submit-text">Notes (optional)</Label>
              <Textarea id="submit-text" rows={4} maxLength={5000} value={submitText} onChange={(e) => setSubmitText(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="submit-url">Secure link to your work (https://)</Label>
              <Input id="submit-url" type="url" placeholder="https://…" value={submitUrl} onChange={(e) => setSubmitUrl(e.target.value)} />
              <p className="text-xs text-muted-foreground">Any link that starts with https:// works (Google Drive, Dropbox, Figma, GitHub, your own site and so on). {LINK_SHARING_REMINDER}.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="submit-file">Or upload a file (up to {UPLOAD_LIMIT_LABEL})</Label>
              <Input id="submit-file" type="file" onChange={(e) => setSubmitFile(e.target.files?.[0] ?? null)} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubmitTask(null)} disabled={submitting}>Cancel</Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                {submitting ? "Submitting…" : "Submit work"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={reviewing !== null} onOpenChange={(open) => { if (!open) setReviewing(null); }}>
        <DialogContent className="workspace-theme border-border bg-card text-card-foreground sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{reviewing?.action === "revision" ? "Request a revision" : "Open a dispute"}</DialogTitle>
            <DialogDescription>{reviewing?.action === "revision" ? "Explain what needs to change. The professional gets a fresh time window." : "Tell us what went wrong. An admin will review this task."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReviewSubmit} className="space-y-4">
            {reviewError && <Alert variant="destructive"><AlertDescription>{professionalWording(reviewError)}</AlertDescription></Alert>}
            <div className="space-y-2">
              <Label htmlFor="review-comment">{reviewing?.action === "revision" ? "What's needed" : "Reason (optional)"}</Label>
              <Textarea id="review-comment" rows={4} maxLength={2000} value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} />
            </div>
            {reviewing?.action === "dispute" && <div className="space-y-2">
              <Label htmlFor="dispute-evidence">Evidence link (optional)</Label>
              <Input id="dispute-evidence" type="url" placeholder="https://…" value={disputeEvidence} onChange={(e) => setDisputeEvidence(e.target.value)} />
              <p className="text-xs text-muted-foreground">{LINK_SHARING_REMINDER}.</p>
              <Label htmlFor="dispute-evidence-file">Evidence file (optional)</Label>
              <Input id="dispute-evidence-file" type="file" onChange={(e) => setDisputeFile(e.target.files?.[0] ?? null)} />
              <p className="text-xs text-muted-foreground">A screenshot, photo or document, up to {UPLOAD_LIMIT_LABEL}. You can add more from the task card afterwards.</p>
            </div>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReviewing(null)}>Cancel</Button>
              <Button type="submit" variant={reviewing?.action === "revision" ? "default" : "destructive"} disabled={reviewBusy !== null}>
                {reviewing?.action === "revision" ? "Send back to professional" : "Open dispute"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default function RoleDashboard({ toolsOnly = false }: { toolsOnly?: boolean }) {
  const { user, role } = useAuth();
  // A role switch resets task lists and open dialogs before loading the other workspace.
  return <Dashboard toolsOnly={toolsOnly} key={`${user?.id ?? "signed-out"}:${role ?? "loading"}:${toolsOnly}`} />;
}

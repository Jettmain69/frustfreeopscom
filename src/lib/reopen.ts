/** Rules for re-opening a finished task with the same worker; the request/offer RPCs enforce the same checks. */
export const REOPEN_SCOPE_MIN = 100;
export const REOPEN_SCOPE_MAX = 5000;
export const REOPEN_PRICE_LIMIT = 400;

export type ReopenRequest = {
  id: string; task_id: string; client_id: string; worker_id: string; scope: string;
  status: string; amount: number | null; amount_by: string | null; post_id: string | null; new_task_id: string | null; created_at: string;
};

const ACTIVE = ["awaiting_worker", "negotiating", "agreed"];
export const reopenIsActive = (r: Pick<ReopenRequest, "status"> | undefined | null) => !!r && ACTIVE.includes(r.status);

/** The client can start a request only on a finished task with no request in progress. */
export const canRequestReopen = (taskStatus: string, isClient: boolean, latest: Pick<ReopenRequest, "status"> | undefined | null) =>
  isClient && (taskStatus === "approved" || taskStatus === "resolved") && !reopenIsActive(latest);

/** The tab shows to the client on a finished task, and to the worker once the client has asked. */
export const reopenTabVisible = (taskStatus: string, isClient: boolean, requestCount: number) =>
  requestCount > 0 || (isClient && (taskStatus === "approved" || taskStatus === "resolved"));

type Turnable = Pick<ReopenRequest, "status" | "amount_by" | "client_id" | "worker_id">;
/** What this member can do next: the worker names the first price, then each side answers the other's offer. */
export const reopenTurn = (r: Turnable | undefined | null, userId: string): "price" | "answer" | "pay" | "wait" | "none" => {
  if (!r || !reopenIsActive(r)) return "none";
  if (r.status === "awaiting_worker") return userId === r.worker_id ? "price" : "wait";
  if (r.status === "negotiating") return r.amount_by === userId ? "wait" : "answer";
  return userId === r.client_id ? "pay" : "wait";
};
export const reopenNeedsMe = (r: Turnable | undefined | null, userId: string) => ["price", "answer", "pay"].includes(reopenTurn(r, userId));

export const reopenPriceError = (value: string) => {
  const text = value.trim(), n = Number(text);
  if (!text || !Number.isFinite(n) || n <= 0) return "Enter a price in USD.";
  if (n >= REOPEN_PRICE_LIMIT) return "The price must be under $400.";
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return "Use no more than two decimals.";
  return "";
};

export const reopenStatusLabel = (r: Turnable, userId: string) => {
  const client = userId === r.client_id;
  switch (r.status) {
    case "awaiting_worker": return client ? "Waiting for the worker's price" : "The client asked for more updates — name your price";
    case "negotiating": return r.amount_by === userId ? "Waiting for an answer to your offer" : "An offer is waiting for your answer";
    case "agreed": return client ? "Price agreed — review the milestones and pay to start" : "Price agreed — waiting for the client's payment";
    case "funded": return "Paid — the new task is in your Tasks list";
    default: return "Request closed";
  }
};

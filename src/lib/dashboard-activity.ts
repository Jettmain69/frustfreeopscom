export type DashboardRole = "client" | "worker";

/** Presentation filter only; participant access is still enforced by the server. */
export function activityForRole<T extends { client_id: string; worker_id: string }>(
  items: readonly T[], userId: string, role: DashboardRole,
): T[] {
  return items.filter(item => (role === "client" ? item.client_id : item.worker_id) === userId);
}
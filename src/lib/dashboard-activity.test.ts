import { describe, expect, it } from "vitest";
import { activityForRole } from "./dashboard-activity";

const items = [
  { id: "posted", client_id: "dual-role", worker_id: "other-worker" },
  { id: "worked", client_id: "other-client", worker_id: "dual-role" },
  { id: "unrelated", client_id: "other-client", worker_id: "other-worker" },
];

describe("dashboard activity separation for an account with both roles", () => {
  it("shows only client activity in the client dashboard", () => {
    expect(activityForRole(items, "dual-role", "client").map(item => item.id)).toEqual(["posted"]);
  });
  it("shows only worker activity in the worker dashboard", () => {
    expect(activityForRole(items, "dual-role", "worker").map(item => item.id)).toEqual(["worked"]);
  });
});
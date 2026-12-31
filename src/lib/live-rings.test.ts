import { expect, it } from "vitest";
import { ringFrom, ringsRefreshList, ringsTouchAccount, ringsTouchBoard, ringsTouchOwnWork } from "./live-rings";

it("reads the kind of change, and treats a ring without one as anything", () => {
  expect(ringFrom(true, { scope: "tasks" })).toBe("board:tasks");
  expect(ringFrom(false, { scope: "task_messages" })).toBe("own:task_messages");
  expect(ringFrom(true, {})).toBe("all");
  expect(ringFrom(false, undefined)).toBe("all");
});
it("refreshes the workers' Home board for every posted, edited or removed task", () => {
  expect(ringsRefreshList(["board:tasks"], "open-task-board")).toBe(true);
  expect(ringsRefreshList(["board:quote_requests"], "quote-center")).toBe(true);
  expect(ringsRefreshList(["board:tasks"], "a-list-added-later")).toBe(true);
  expect(ringsTouchBoard(["board:tasks"])).toBe(true);
});
it("leaves a member's private lists and account alone when somebody else posts", () => {
  for (const list of ["notifications", "task-message-unread", "direct-unread", "client-tools"]) expect(ringsRefreshList(["board:tasks"], list)).toBe(false);
  expect(ringsTouchOwnWork(["board:tasks"])).toBe(false);
  expect(ringsTouchAccount(["board:tasks"])).toBe(false);
});
it("refreshes only conversations and alerts for a chat message", () => {
  expect(ringsRefreshList(["own:task_messages"], "notifications")).toBe(true);
  expect(ringsRefreshList(["own:task_messages"], "open-task-board")).toBe(false);
  expect(ringsRefreshList(["own:task_messages", "own:tasks"], "open-task-board")).toBe(true);
});
it("rechecks the account, not the project lists, for a payout status change", () => {
  expect(ringsTouchAccount(["own:worker_check"])).toBe(true);
  expect(ringsRefreshList(["own:worker_check"], "open-task-board")).toBe(false);
});
it("refreshes everything a member's own change or a reconnect may touch, but never asks the AI again", () => {
  for (const ring of ["all", "own:tasks", "own:worker_notifications", "own:worker_hold"] as const) {
    expect(ringsRefreshList([ring], "notifications")).toBe(true);
    expect(ringsRefreshList([ring], "open-task-board")).toBe(true);
    expect(ringsTouchOwnWork([ring])).toBe(true);
    expect(ringsRefreshList([ring], "ai-suggestions")).toBe(false);
  }
});

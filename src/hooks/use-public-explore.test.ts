import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { subscribePublicExplore } from "./use-public-explore";

const mocks = vi.hoisted(() => ({ channel: vi.fn(), remove: vi.fn(), ring: undefined as undefined | (() => void), status: undefined as undefined | ((s: string) => void) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { channel: mocks.channel, removeChannel: mocks.remove } }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("removes switched-off previews from an active query on a data-free ring, coalesces bursts and cleans up", async () => {
  vi.useFakeTimers(); vi.stubGlobal("window", globalThis);
  const channel = { on: vi.fn((_type, _filter, cb) => { mocks.ring = cb; return channel; }), subscribe: vi.fn(cb => { mocks.status = cb; return channel; }) };
  mocks.channel.mockReturnValue(channel);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let listed = true;
  const fetch = vi.fn(async () => ({ tasks: listed ? [{ title: "Public task" }] : [] }));
  const observer = new QueryObserver(client, { queryKey: ["public-explore"], queryFn: fetch });
  const stop = observer.subscribe(() => {});
  await observer.refetch();
  expect(observer.getCurrentResult().data?.tasks).toHaveLength(1);
  const cleanup = subscribePublicExplore(client);
  expect(mocks.channel).toHaveBeenCalledWith("public-explore", { config: { private: true } });
  mocks.status!("SUBSCRIBED");
  listed = false; mocks.ring!(); mocks.ring!();
  await vi.advanceTimersByTimeAsync(120);
  expect(observer.getCurrentResult().data?.tasks).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(2);
  mocks.status!("SUBSCRIBED"); await vi.advanceTimersByTimeAsync(120);
  expect(fetch).toHaveBeenCalledTimes(3);
  mocks.ring!(); cleanup(); await vi.advanceTimersByTimeAsync(120);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(mocks.remove).toHaveBeenCalledWith(channel);
  stop(); client.clear();
});
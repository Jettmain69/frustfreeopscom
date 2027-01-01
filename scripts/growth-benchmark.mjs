// Node 22 --experimental-strip-types --expose-gc scripts/growth-benchmark.mjs
// JavaScript only. No database client or environment configuration.
// For comparison, supply a local copy of the baseline model from 8273c91.
const baseline = process.argv.includes('--baseline');
const { analyze } = await import(baseline ? './growth-baseline.ts' : '../src/growth/model.ts');
import { performance } from 'node:perf_hooks';
const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const id = (i) => '00000000-0000-4000-8000-' + String(i).padStart(12, '0');
const date = (i) => '2025-02-' + String(1 + (i % 28)).padStart(2, '0');
const stamp = (i) => date(i) + 'T12:00:00.000Z';
const people = seq(10000, (i) => ({
  id: id(i),
  visitor: id(i),
  joined: stamp(i),
  name: 'Fixture ' + i,
  email: i + '@example.invalid',
  role: i < 5000 ? 'client' : 'worker',
  bio: true,
  verification: 'verified',
}));
const base = {
  boss: true,
  people,
  staff: [],
  waiting: [],
  tickets: [],
  history: [],
  billing: [],
  logins: [],
  quotes: [],
  hires: [],
  refunds: [],
  cutoff: null,
};
function makeData(compact) {
  const entries = seq(10000, (i) => ({
    id: id(i),
    kind: 'lead',
    created: stamp(i),
    changed: stamp(i),
    data: { Name: 'Fixture ' + i, Email: i + '@example.invalid', Stage: 'New' },
  }));
  const visits = seq(100000, (i) => ({
    visitor: id(i % 50000),
    day: date(i),
    seen: stamp(i),
    tags: { source: ['instagram', 'linkedin', 'muse', 'direct'][i % 4], campaign: 'launch' + (i % 40) },
  }));
  const tasks = seq(50000, (i) => ({
    id: id(i),
    client: id(i % 5000),
    posted: stamp(i),
    status: i % 10 ? 'approved' : 'open',
    responded: Boolean(i % 10),
    completed: i % 10 ? stamp(i + 1) : null,
    cancelled: null,
  }));
  if (!compact)
    return { ...base, entries, visits: visits.sort((a, b) => a.seen.localeCompare(b.seen)), tasks };
  const grouped = new Map(),
    daily = new Map(),
    clients = new Map(),
    open = [];
  for (let i = 0; i < 50000; i++) {
    const [a, b] = [visits[i], visits[i + 50000]].sort((a, b) => a.day.localeCompare(b.day));
    const row = [i < 10000 ? id(i) : null, a.tags.source, a.tags.campaign, [a.day, b.day]];
    const key = JSON.stringify(row);
    if (!grouped.has(key)) grouped.set(key, [...row, 0]);
    grouped.get(key)[4]++;
  }
  function bucket(t) {
    const dt = t.slice(0, 10);
    if (!daily.has(dt)) daily.set(dt, [dt, 0, 0, 0, 0]);
    return daily.get(dt);
  }
  for (const t of tasks) {
    if (!clients.has(t.client)) clients.set(t.client, []);
    clients.get(t.client).push(t.posted);
    bucket(t.posted)[1]++;
    if (!t.responded) {
      open.push([t.id, t.client]);
      bucket(t.posted)[2]++;
    }
    if (t.completed) bucket(t.completed)[3]++;
  }
  const counts = Array.from(clients, ([client, days]) => {
    days.sort();
    return [
      client,
      days[0],
      [...new Set(days.map((d) => d.slice(0, 10)))],
      days.filter((d) => d === days[0]).length,
    ];
  });
  return {
    ...base,
    entries: [],
    traffic: [...grouped.values()],
    taskSummary: { daily: [...daily.values()], clients: counts, open },
    leadStats: { qualified: 0, due: 0 },
    qualifications: [],
  };
}
const d = makeData(!baseline);
global.gc();
const retained = process.memoryUsage().heapUsed;
const bytes = Buffer.byteLength(JSON.stringify(d));
let a;
const times = seq(7, () => {
  const start = performance.now();
  a = analyze(d, ['2025-02-01', '2025-02-28']);
  return performance.now() - start;
});
console.log(
  JSON.stringify({
    bytes,
    retained,
    times,
    peakRSSKiB: process.resourceUsage().maxRSS,
    groups: a.groups,
    channels: a.channels.sort((a, b) => a.Source.localeCompare(b.Source)),
    campaigns: a.campaigns.sort((a, b) => a.Source.localeCompare(b.Source)),
    funnel: a.funnel,
  }),
);

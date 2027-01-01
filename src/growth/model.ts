export type Fields = Record<string, string>;
export type Entry = { id: string; kind: string; data: Fields; created: string; changed: string };
type Person = {
  id: string;
  name: string;
  email: string;
  role: string;
  joined: string;
  seen: string;
  verification: string;
  bio: boolean;
  visitor: string;
};
type Bill = {
  member: string;
  occurred: string;
  event: string;
  cents: number;
  monthly_cents: number;
  promo: boolean;
};
export interface Data {
  viewer: string;
  boss: boolean;
  entries: Entry[];
  history: { action: string; item: string; at: string; snapshot: Fields; actor: string }[];
  staff: { name: string; id: string }[];
  people: Person[];
  leadStats: { qualified: number; due: number };
  qualifications: [item: string, day: string][];
  taskSummary: {
    clients: [client: string, first: string, days: string[], firstCount: number][];
    daily: [date: string, posts: number, noReply: number, done: number, cancelled: number][];
    open: [id: string, client: string][];
  };
  waiting: { id: string; client: string }[];
  tickets: { id: string; client: string; category: string }[];
  traffic: [linkedBrowser: string | null, source: string, campaign: string, days: string[], weight: number][];
  quotes: { at: string; worker: string }[];
  selected?: { at: string; worker: string }[];
  hires: { at: string; worker: string }[];
  logins: { id: string; at: string }[];
  billing: Bill[];
  cutoff: string;
  refunds: string[];
}
export const day = (date = new Date()) => date.toISOString().slice(0, 10);
export const monthRange = (month: string, offset = 0) => {
  const [y, m] = month.split('-').map(Number);
  return [day(new Date(Date.UTC(y, m - 1 + offset, 1))), day(new Date(Date.UTC(y, m + offset, 0)))];
};
export const preset = (label: string, today = day()) => {
  if (label.includes('month')) return monthRange(today.slice(0, 7), label.startsWith('Previous') ? -1 : 0);
  return [
    day(new Date(Date.parse(today) - ((parseInt(label.replace('Last ', '')) || 1) - 1) * 86400000)),
    today,
  ];
};
export const rate = (n: number, d: number) =>
  d > 0 && Number.isFinite(n) ? ((100 * n) / d).toFixed(1) + '%' : '—';
const distinct = (ids: string[]) => new Set(ids).size;
export function channel(s = '') {
  const selected = (
    {
      ig: 'Instagram',
      instagram: 'Instagram',
      linkedin: 'LinkedIn',
      x: 'X',
      twitter: 'X',
      muse: 'Muse',
      whatsapp: 'WhatsApp',
      referral: 'Referrals',
      referrals: 'Referrals',
      direct: 'Direct',
      organic: 'Organic search',
      google: 'Organic search',
      bing: 'Organic search',
    } as Fields
  )[s.toLowerCase()];
  return typeof selected === 'string' ? selected : 'Other';
}
export function analyze(d: Data, [from, to]: string[]) {
  const within = (v: string) => !!v && v.slice(0, 10) >= from && v.slice(0, 10) <= to;
  const beforeEnd = (v: string) => !!v && v.slice(0, 10) <= to;
  const ids = new Set<string>(),
    first = new Map<string, [string, string]>();
  const sources = new Map<string, number>(),
    campaignCounts = new Map<string, number>();
  let unique = 0,
    visitorDays = 0;
  for (const [id, source, campaign, days, weight] of d.traffic) {
    const name = channel(source || ''),
      label = name + ' / ' + (campaign || 'untagged');
    if (id) first.set(id, [name, label]);
    const count = days.filter(within).length;
    if (!count) continue;
    if (id) ids.add(id);
    unique += weight;
    visitorDays += weight * count;
    sources.set(name, (sources.get(name) || 0) + weight);
    campaignCounts.set(label, (campaignCounts.get(label) || 0) + weight);
  }
  const signups = d.people.filter((p) => within(p.joined));
  const posted = new Map(d.taskSummary.clients.map(([id, date]) => [id, date]));
  const repeat = d.taskSummary.clients.filter(([, firstPost, days, n]) =>
    days.some((day) => within(day) && (day > firstPost.slice(0, 10) || n > 1)),
  ).length;
  let posts = 0,
    unanswered = 0,
    completed = 0,
    cancelled = 0;
  for (const [date, n, no, done, cancel] of d.taskSummary.daily) {
    if (within(date)) {
      posts += n;
      unanswered += no;
      completed += done;
      cancelled += cancel;
    }
  }
  const events = d.billing.filter((b) => within(b.occurred));
  const covered =
    !!d.cutoff &&
    (to >= day() ? d.cutoff.slice(0, 10) >= day() : Date.parse(d.cutoff) >= Date.parse(to) + 86400000 - 1);
  const live = (value: number | string) => (covered ? value : '—');
  const active = (rows: Bill[]) =>
    Array.from(
      new Map(
        rows.filter((b) => ['start', 'renew', 'cancel'].includes(b.event)).map((b) => [b.member, b]),
      ).values(),
    ).filter((b) => b.event !== 'cancel');
  const end = active(d.billing.filter((b) => beforeEnd(b.occurred))),
    start = active(d.billing.filter((b) => b.occurred.slice(0, 10) < from));
  const activeMembers = new Set(end.map((e) => e.member));
  const starts = events.filter((b) => b.event === 'start'),
    paid = new Set(starts.map((b) => b.member));
  const counts = (event: string) => events.filter((b) => b.event === event).length;
  const lastLogin = new Map<string, string>();
  for (const l of d.logins)
    if (beforeEnd(l.at) && l.at > (lastLogin.get(l.id) || '')) lastLogin.set(l.id, l.at);
  const logged = new Set(d.logins.filter((l) => within(l.at)).map((l) => l.id));
  const clients = d.people.filter((p) => p.role === 'client');
  const inactive = d.people.filter(
    (p) =>
      beforeEnd(p.joined) &&
      Date.parse(to > day() ? day() : to) - Date.parse(lastLogin.get(p.id) || p.joined) >= 30 * 86400000,
  );
  const linked = signups.filter((p) => ids.has(p.visitor));
  const breakdown = (campaign: boolean) => {
    const totals = campaign ? campaignCounts : sources;
    const groups = new Map<string, Person[]>();
    for (const person of d.people) {
      const key = first.get(person.visitor)?.[campaign ? 1 : 0] || 'Unattributed';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(person);
    }
    return Array.from(new Set([...totals.keys(), ...groups.keys()]))
      .map((Source) => {
        const people = groups.get(Source) || [];
        const Visitors = totals.get(Source) || 0;
        const registered = people.filter((p) => within(p.joined));
        return {
          Source,
          Visitors,
          Registrations: registered.length,
          Freelancers: registered.filter((p) => p.role === 'worker').length,
          'First tasks': people.filter((p) => within(posted.get(p.id))).length,
          Pro: live(people.filter((p) => paid.has(p.id)).length),
          'Paid clients': live(people.filter((p) => p.role === 'client' && paid.has(p.id)).length),
          Rate: rate(registered.filter((p) => ids.has(p.visitor)).length, Visitors),
        };
      })
      .filter((r) => r.Visitors || r.Registrations || r['First tasks'] || Number(r.Pro));
  };
  const channels = breakdown(false),
    campaigns = breakdown(true);
  const rank = (field: keyof (typeof channels)[number], low = false) => {
    const pool = channels.filter(
      (x) => x.Source !== 'Unattributed' && (field === 'Rate' ? x.Visitors : Number(x[field]) > 0),
    );
    const val = (x: (typeof pool)[number]) => parseFloat(String(x[field]));
    pool.sort((a, b) => (val(b) - val(a)) * (low ? -1 : 1));
    return (
      pool
        .filter((x) => val(x) === val(pool[0]))
        .map((x) => x.Source)
        .join(', ') || '—'
    );
  };
  const insights = {
    'Most registrations': rank('Registrations'),
    'Paying clients': rank('Paid clients'),
    'Freelancer acquisition': rank('Freelancers'),
    'Highest conversion': rank('Rate'),
    'Lowest conversion': rank('Rate', true),
    'Traffic without registrations':
      campaigns
        .filter((c) => c.Visitors && !c.Registrations)
        .map((c) => c.Source)
        .join(', ') || 'None observed',
  };
  const groups = {
    Acquisition: {
      'Visitor-days': visitorDays,
      'Unique browsers': unique,
      Clients: signups.filter((p) => p.role === 'client').length,
      Freelancers: signups.filter((p) => p.role === 'worker').length,
      'Linked signup rate': rate(linked.length, unique),
      'Qualified leads': distinct(d.qualifications.filter(([, at]) => within(at)).map(([item]) => item)),
    },
    Marketplace: {
      'Active clients': clients.filter((p) => logged.has(p.id)).length,
      'Active freelancers': d.people.filter((p) => p.role === 'worker' && logged.has(p.id)).length,
      'Tasks posted': posts,
      Quotations: d.quotes.filter((q) => within(q.at)).length,
      'Fixed hires': distinct((d.selected || []).filter((h) => within(h.at)).map((h) => h.worker)),
      'Workers assigned': distinct(d.hires.filter((h) => within(h.at)).map((h) => h.worker)),
      Completed: completed,
      Cancelled: cancelled,
      'No response': unanswered,
      'Response rate': rate(posts - unanswered, posts),
    },
    Revenue: {
      'Active Pro': live(end.length),
      'New subscriptions': live(starts.length),
      'Paying users': live(
        distinct(events.filter((e) => ['start', 'renew'].includes(e.event)).map((e) => e.member)),
      ),
      'Gross USD': live(
        (
          events.filter((e) => ['start', 'renew'].includes(e.event)).reduce((s, e) => s + e.cents, 0) / 100
        ).toFixed(2),
      ),
      'MRR USD': live((end.reduce((s, e) => s + e.monthly_cents, 0) / 100).toFixed(2)),
      Promotional: live(end.filter((b) => b.promo).length),
      Standard: live(end.filter((b) => !b.promo).length),
      Cancellations: live(counts('cancel')),
      Failures: live(counts('fail')),
      'Pro refunds': live(counts('refund')),
      'Live task refunds': d.refunds.filter(within).length,
    },
    Retention: {
      'Returning clients': clients.filter((p) => p.joined.slice(0, 10) < from && logged.has(p.id)).length,
      'Repeat posters': repeat,
      Renewals: live(counts('renew')),
      'Renewal share': live(rate(counts('renew'), counts('renew') + counts('cancel'))),
      Churn: live(rate(start.filter((s) => !activeMembers.has(s.member)).length, start.length)),
      'Inactive 30d': inactive.length,
      'Referral conversions': d.entries.filter(
        (e) => e.kind === 'referral' && e.data.Review === 'Verified' && within(e.data.Qualified),
      ).length,
    },
  };
  const funnel = {
    'Unique browsers': unique,
    'Linked signups': linked.length,
    'Posted first task': linked.filter((p) => within(posted.get(p.id))).length,
    'Also started Pro': live(linked.filter((p) => within(posted.get(p.id)) && paid.has(p.id)).length),
  };
  return { groups, channels, campaigns, insights, funnel, active: covered ? end : [], inactive, covered };
}
export const metrics =
  'Videos Views Reach Impressions Engagement Likes Comments Shares Clicks Visits Leads Conversions'.split(
    ' ',
  );
export function muse(rows: Fields[], month: string, a: ReturnType<typeof analyze>) {
  return rows
    .filter((r) => r.Month === month)
    .map((r) => {
      const similar = rows.filter(
        (x) =>
          x.Platform.toLowerCase() === r.Platform.toLowerCase() &&
          x.Campaign.toLowerCase() === r.Campaign.toLowerCase(),
      );
      const prev = similar.find(
        (x) => x.Month === monthRange(month, -1)[0].slice(0, 7) && x.Content === r.Content,
      );
      const eng = (x: Fields) => rate(parseFloat(x.Engagement), Number(x.Impressions));
      const peers = similar
        .filter((x) => x.Month === month && eng(x) !== '—')
        .sort((a, b) => parseFloat(eng(b)) - parseFloat(eng(a)));
      const match = a.campaigns.find(
        (c) =>
          c.Source === channel(r.Platform) + ' / ' + r.Campaign.toLowerCase() &&
          channel(r.Platform) !== 'Other',
      );
      return {
        ...r,
        'Engagement / impressions': eng(r),
        'Leads / visits': rate(parseFloat(r.Leads), Number(r.Visits)),
        'Prior engagement': prev ? eng(prev) : '—',
        Performance:
          peers.length > 1 && eng(peers[0]) !== eng(peers[peers.length - 1])
            ? peers[0] === r
              ? 'Best'
              : peers[peers.length - 1] === r
                ? 'Lowest'
                : '—'
            : '—',
        'Site browsers': match?.Visitors ?? '—',
        'Site registrations': match?.Registrations ?? '—',
        'Site Pro': match?.Pro ?? '—',
        Missing: metrics.filter((k) => !r[k]).join(', ') || 'None',
      };
    });
}
export function monthly(d: Data, m: string) {
  const a = analyze(d, monthRange(m)),
    b = analyze(d, monthRange(m, -1));
  const content = muse(
    d.entries.filter((e) => e.kind === 'muse').map((e) => e.data),
    m,
    a,
  );
  const diff = a.groups.Acquisition.Clients - b.groups.Acquisition.Clients;
  const lines = [
    m + ' • Business review (UTC)',
    'Executive summary',
    diff +
      ' change in client registrations vs prior month. ' +
      a.groups.Marketplace.Completed +
      ' completions. ' +
      a.groups.Marketplace['No response'] +
      ' posts without recorded responses.',
    'Marketing',
    ...Object.entries(a.insights).map(([k, v]) => k + ' · ' + v),
  ];
  for (const [name, rows] of Object.entries({
    Channels: a.channels,
    Campaigns: a.campaigns,
    'Muse • site results repeat by campaign, never sum': content,
  })) {
    lines.push(
      name,
      ...(rows.length
        ? rows.map((x) =>
            Object.entries(x)
              .map(([k, v]) => k + ' ' + v)
              .join(' | '),
          )
        : ['No records']),
    );
  }
  for (const [group, values] of Object.entries(a.groups)) {
    lines.push(
      group + ' • selected / prior',
      ...Object.entries(values).map(([k, v]) => k + '   ' + v + ' / ' + b.groups[group][k]),
    );
  }
  lines.push(
    'Prior decisions and outcomes',
    ...d.entries
      .filter((e) => e.kind === 'decision' && e.data.Month < m)
      .map((e) =>
        [
          e.data.Month,
          e.data.Description,
          e.data.Status,
          e.data['Expected result'],
          e.data['Actual result'],
        ].join(' | '),
      ),
  );
  return [
    ...lines,
    'Recommendations',
    'Scale only after validating paying-client volume for ' + a.insights['Paying clients'] + '.',
    'Review or pause after checking tagging and sample size • ' + a.insights['Traffic without registrations'],
    'Prioritize outreach for ' +
      a.groups.Marketplace['No response'] +
      ' unresponsive listings and ' +
      a.inactive.length +
      ' inactive accounts.',
    '— indicates insufficient evidence. Billing coverage through ' + (d.cutoff || 'unavailable'),
  ].join('\n');
}

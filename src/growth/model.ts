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
  tasks: {
    id: string;
    posted: string;
    completed: string;
    cancelled: string;
    status: string;
    client: string;
    responded: boolean;
  }[];
  waiting: { id: string; client: string }[];
  tickets: { id: string; client: string; category: string }[];
  visits: { visitor: string; seen: string; tags: Fields }[];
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
  return (
    (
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
    )[s.toLowerCase()] || 'Other'
  );
}
export function analyze(d: Data, [from, to]: string[]) {
  const within = (v: string) => !!v && v.slice(0, 10) >= from && v.slice(0, 10) <= to;
  const beforeEnd = (v: string) => !!v && v.slice(0, 10) <= to;
  const visits = d.visits.filter((v) => within(v.seen)),
    ids = new Set(visits.map((v) => v.visitor));
  const first = new Map([...d.visits].reverse().map((v) => [v.visitor, v]));
  const signups = d.people.filter((p) => within(p.joined));
  const tasks = d.tasks.filter((t) => within(t.posted));
  const posted = new Map(
    [...d.tasks].sort((a, b) => b.posted.localeCompare(a.posted)).map((t) => [t.client, t.posted]),
  );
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
      beforeEnd(p.joined) && Date.parse(to) - Date.parse(lastLogin.get(p.id) || p.joined) >= 30 * 86400000,
  );
  const linked = signups.filter((p) => ids.has(p.visitor));
  const breakdown = (campaign: boolean) => {
    const group = (id: string) => {
      const t = first.get(id)?.tags;
      return t ? channel(t.source) + (campaign ? ' / ' + (t.campaign || 'untagged') : '') : 'Unattributed';
    };
    return Array.from(new Set([...ids, ...d.people.map((p) => p.visitor)].map(group)))
      .map((Source) => {
        const people = d.people.filter((p) => group(p.visitor) === Source);
        const Visitors = Array.from(ids).filter((id) => group(id) === Source).length;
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
      'Visitor-days': visits.length,
      'Unique browsers': ids.size,
      Clients: signups.filter((p) => p.role === 'client').length,
      Freelancers: signups.filter((p) => p.role === 'worker').length,
      'Linked signup rate': rate(linked.length, ids.size),
      'Qualified leads': distinct(
        d.history
          .filter((h) => h.action === 'lead' && within(h.at) && h.snapshot.Stage === 'Qualified')
          .map((h) => h.item),
      ),
    },
    Marketplace: {
      'Active clients': clients.filter((p) => logged.has(p.id)).length,
      'Active freelancers': d.people.filter((p) => p.role === 'worker' && logged.has(p.id)).length,
      'Tasks posted': tasks.length,
      Quotations: d.quotes.filter((q) => within(q.at)).length,
      'Fixed hires': distinct((d.selected || []).filter((h) => within(h.at)).map((h) => h.worker)),
      'Workers assigned': distinct(d.hires.filter((h) => within(h.at)).map((h) => h.worker)),
      Completed: d.tasks.filter((t) => within(t.completed)).length,
      Cancelled: d.tasks.filter((t) => within(t.cancelled)).length,
      'No response': tasks.filter((t) => !t.responded).length,
      'Response rate': rate(tasks.filter((t) => t.responded).length, tasks.length),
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
      'Repeat posters': distinct(tasks.filter((t) => posted.get(t.client) < t.posted).map((t) => t.client)),
      Renewals: live(counts('renew')),
      'Renewal share': live(rate(counts('renew'), counts('renew') + counts('cancel'))),
      Churn: live(rate(start.filter((s) => !end.some((e) => e.member === s.member)).length, start.length)),
      'Inactive 30d': inactive.length,
      'Referral conversions': d.entries.filter(
        (e) => e.kind === 'referral' && e.data.Review === 'Verified' && within(e.data.Qualified),
      ).length,
    },
  };
  const funnel = {
    'Unique browsers': ids.size,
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

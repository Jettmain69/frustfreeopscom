import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import {
  analyze,
  day,
  metrics,
  monthRange,
  monthly,
  muse,
  preset,
  type Data,
  type Entry,
  type Fields,
} from './model';
import { parse, csv, validate } from './imports';
import './growth.css';

const tabs = [
  'Overview',
  'Marketing Analytics',
  'CRM & Leads',
  'Conversion Funnel',
  'Muse Reports',
  'Customer Success',
  'Referrals',
  'Monthly Business Reports',
  'Founder Decisions & Action Tracker',
  'Notifications',
];
const forms = {
  lead: [
    'Name',
    'Email',
    'Country',
    'Contact',
    'Category',
    'Source',
    'Campaign',
    'Stage',
    'Owner',
    'Last contact',
    'Due',
    'Notes',
    'Conversion',
  ],
  follow: ['Case', 'Priority', 'Owner', 'Due', 'Status', 'Notes'],
  muse: ['Month', 'Platform', 'Campaign', 'Content', 'Type', ...metrics, 'Funnel', 'Results', 'Notes'],
  referral: [
    'Code',
    'Referrer',
    'Referred',
    'Source',
    'Partner type',
    'Evidence',
    'Review',
    'Qualified',
    'Eligibility',
  ],
  decision: [
    'Month',
    'Description',
    'Observations',
    'Agree',
    'Disagree',
    'Changes',
    'Stop',
    'Continue',
    'Experiments',
    'Priority',
    'Owner',
    'Due',
    'Status',
    'Expected result',
    'Actual result',
    'Completion notes',
  ],
};
type Kind = keyof typeof forms;
const choices = {
  Stage: 'New|Contacted|Interested|Qualified|Registered|Activated|Pro prospect|Paid|Retained|Lost|Archived',
  Category: 'Potential client|Existing client|Potential freelancer|Existing freelancer|Agency/partner',
  Priority: 'Normal|High|Urgent|Low',
  Status: 'Not started|In progress|Under review|Completed|Cancelled',
  Review: 'Pending|Verified|Rejected',
  Eligibility: 'Pending|Eligible|Ineligible',
  'Partner type': 'Client|Freelancer|Agency',
};
const busyError = (e: unknown) => (e instanceof Error ? e.message : 'Request failed');
type GrowthResults = {
  read: Data; leads: { rows: Entry[]; total: number }; save: string; export: boolean;
  activity: Data['history']; cases: [string, string][]; file: string; digest: boolean;
};
async function rpc<T extends keyof GrowthResults>(op: T, k = '', doc: Fields = {}, item?: string, attachment?: string) {
  const { data, error } = await (supabase.rpc as unknown as (name: 'admin_growth_ops', args: {
    op: string; k: string; doc: Fields; item?: string; attachment?: string;
  }) => PromiseLike<{ data: GrowthResults[T]; error: { code: string; message: string } | null }>)('admin_growth_ops', {
    op,
    k,
    doc,
    item,
    attachment,
  });
  if (error)
    throw Error(error.code === '23505' ? 'Duplicate entry. Open the existing record.' : error.message);
  return data;
}
function download(name: string, blob: Blob) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
function PagedActivity({ id, owner, assign }: {
  id?: string;
  owner?: (id: string) => string;
  assign?: (label: string) => void;
}) {
  const [offset, move] = useState(0);
  const [rows, set] = useState<object[]>();
  const [error, fail] = useState('');
  useEffect(() => {
    let live = true;
    set(undefined);
    fail('');
    rpc(id ? 'activity' : 'cases', '', { offset: String(offset) }, id)
      .then((page) => {
        if (!live) return;
        if (id) set((page as Data['history']).map(h => ({ At: h.at, By: owner(h.actor), ...h.snapshot })));
        else set((page as [string, string][]).map(([issue, account]) => ({
          Issue: issue, Account: account,
          Action: <button onClick={() => assign(issue + ' • ' + account)}>Assign follow-up</button>,
        })));
      })
      .catch(e => { if (live) fail(busyError(e)); });
    return () => { live = false; };
  }, [id, offset, assign, owner]);
  return <>
    {rows ? <Grid key={offset} rows={rows.slice(0, 50)} /> : <p>{error || 'Loading…'}</p>}
    <button disabled={!offset} onClick={() => move(offset - 50)}>Previous</button>
    <button disabled={rows?.length !== 51} onClick={() => move(offset + 50)}>Next</button>
  </>;
}

function Activity({ id, owner }: { id: string; owner: (id: string) => string }) {
  const [opened, show] = useState(false);
  return opened ? <PagedActivity id={id} owner={owner} /> :
    <button onClick={() => show(true)}>Load activity</button>;
}
function Grid({ rows }: { rows: object[] }) {
  const [page, setPage] = useState(0);
  const position = Math.min(page, Math.max(0, Math.ceil(rows.length / 50) - 1));
  if (!rows.length) return <p>No records in this selection.</p>;
  const keys = Array.from(new Set(rows.flatMap(Object.keys)));
  return (
    <div className="overflow-auto max-h-96">
      {rows.length > 50 && (
        <div className="tools">
          <button disabled={!position} onClick={() => setPage(position - 1)}>
            Previous
          </button>
          {position + 1} / {Math.ceil(rows.length / 50)}
          <button disabled={(position + 1) * 50 >= rows.length} onClick={() => setPage(position + 1)}>
            Next
          </button>
        </div>
      )}
      <table>
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(position * 50, position * 50 + 50).map((r, i) => (
            <tr key={i}>
              {keys.map((k) => (
                <td key={k}>{r[k] ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const cards = (values: Record<string, string | number>) => (
  <div className="tiles">
    {Object.entries(values).map(([k, v]) => (
      <div key={k}>
        <small>{k}</small>
        <strong>{v}</strong>
      </div>
    ))}
  </div>
);
export default function Growth() {
  const [d, set] = useState<Data>(),
    [error, fail] = useState('');
  useEffect(() => {
    let dead = false;
    rpc('read')
      .then((data) => {
        if (!dead) set(data);
      })
      .catch((e) => fail(busyError(e)));
    return () => {
      dead = true;
    };
  }, []);
  if (!d) return <p role="status">{error || 'Opening Growth & Operations…'}</p>;
  return <Workspace key={String(d.boss)} d={d} refresh={set} />;
}
export function Workspace({ d, refresh }: { d: Data; refresh: (data: Data) => void }) {
  const [tab, select] = useState(d.boss ? 0 : 2),
    [period, choose] = useState('Last 30 days'),
    [dates, range] = useState(preset('Last 30 days'));
  const [month, pick] = useState(day().slice(0, 7)),
    [query, search] = useState(''),
    [stage, filter] = useState(''),
    [sort, order] = useState('Due');
  const [edit, open] = useState<{ kind: Kind; id?: string }>(),
    [f, fill] = useState<Fields>({}),
    [file, attach] = useState<string>(),
    [msg, tell] = useState(''),
    [pending, wait] = useState(false);
  const [report, show] = useState(''),
    [snapshot, identify] = useState('');
  const records = (k: string) => d.entries.filter((e) => e.kind === k);
  const byId = useMemo(() => new Map(d.people.map((p) => [p.id, p])), [d]);
  const lookup = (id: string) => byId.get(id);
  const owner = useCallback((id: string) => d.staff.find((p) => p.id === id)?.name || id, [d.staff]);
  const begin = useCallback((kind: Kind, data: Fields = {}, id?: string) => {
    fill({
      ...(['muse', 'decision'].includes(kind) ? { Month: month } : {}),
      ...Object.fromEntries(
        Object.entries(choices)
          .filter(([k]) => forms[kind].includes(k))
          .map(([k, v]) => [k, v.split('|')[0]]),
      ),
      ...data,
    });
    document.querySelector('.growth')?.scrollIntoView({ block: 'start' });
    open({ kind, id });
    attach(undefined);
    tell('');
  }, [month]);
  const assignCase = useCallback((label: string) => begin('follow', { Case: label, Due: day() }), [begin]);
  const run = async (fn: () => Promise<void>) => {
    wait(true);
    tell('');
    try {
      await fn();
    } catch (e) {
      tell(busyError(e));
    } finally {
      wait(false);
    }
  };
  const reload = async () => {
    refresh(await rpc('read'));
  };
  const save = async (k: string, data: Fields, id?: string, body?: string) => {
    await rpc('save', k, data, id, body);
    open(undefined);
    await reload();
    tell('Saved to history.');
  };
  async function upload(input: File) {
    if (!input) return;
    attach(undefined);
    fill({ Month: month });
    const ext = input.name.split('.').pop().toLowerCase();
    if (input.size > 5000000) throw Error('5 MB maximum');
    const bytes = new Uint8Array(await input.arrayBuffer());
    validate(bytes, ext);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.slice(i, i + 8192));
    attach(btoa(binary));
    const base = { Month: month, File: input.name };
    try {
      const parsed = await parse(bytes, ext);
      fill({ ...base, ...parsed });
      tell(
        parsed.Month === month
          ? 'Check values before saving.'
          : parsed.Month
            ? 'Reporting month differs from selected month. Review before saving.'
            : 'Reporting month missing. Confirm selected month.',
      );
    } catch {
      fill(base);
      tell('Original retained for saving. Enter metrics manually for one content item.');
    }
  }
  const invalid = !dates[0] || !dates[1] || dates[0] > dates[1] || dates[0] > day();
  const a = useMemo(() => (d.boss ? analyze(d, dates) : null), [d, dates]);
  const [offset, move] = useState(0);
  const [page, setPage] = useState<{ rows: Entry[]; total: number }>();
  const request = useMemo(
    () => (tab === 9 ? { stage: '', query: '', sort: 'Due' } : { stage, query, sort }),
    [tab, stage, query, sort],
  );
  useEffect(() => {
    move(0);
  }, [request]);
  useEffect(() => {
    let live = true;
    setPage(undefined);
    if (tab !== 2 && tab !== 9) return;
    const timer = setTimeout(
      () =>
        rpc('leads', tab === 9 ? 'due' : '', { ...request, offset: String(offset) })
          .then((result) => {
            if (!live) return;
            if (offset > 0 && offset >= result.total) move(0);
            else setPage(result);
          })
          .catch((e) => {
            if (live) tell(busyError(e));
          }),
      200,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [d, tab, request, offset]);
  const due = d.entries.filter(
    (e) =>
      ['follow', 'lead'].includes(e.kind) &&
      e.data.Due &&
      e.data.Due <= day() &&
      !['Cancelled', 'Completed'].includes(e.data.Status) &&
      !['Archived', 'Lost'].includes(e.data.Stage),
  );
  const cases = useMemo(() => {
    const cases: [string, string][] = [];
    d.taskSummary.open.forEach(([id, client]) => cases.push(['No response • ' + id, client]));
    d.waiting.forEach((t) => cases.push(['Awaiting quotes • ' + t.id, t.client]));
    d.tickets.forEach((t) => cases.push(['Open ticket • ' + t.id + ' • ' + t.category, t.client]));
    a?.inactive.forEach((p) => cases.push(['Inactive 30d', p.id]));
    return cases;
  }, [a, d]);
  const alerts: Record<string, number> = {
    'Due follow-ups': due.length + d.leadStats.due,
    'Qualified leads': d.leadStats.qualified,
    'Open without response': cases.filter(([k]) => k.startsWith('No response')).length,
    'Unresolved tickets': d.tickets.length,
    'High-priority tickets': d.tickets.filter((t) =>
      records('follow').some(
        (e) =>
          e.data.Case?.startsWith('Open ticket • ' + t.id + ' •') &&
          ['High', 'Urgent'].includes(e.data.Priority) &&
          !['Cancelled', 'Completed'].includes(e.data.Status),
      ),
    ).length,
  };
  if (d.boss) {
    alerts['Inactive users'] = a.inactive.length;
    alerts['Saved monthly reports'] = records('report').length;
    if (a.covered) {
      alerts['Pro starts'] = Number(a.groups.Revenue['New subscriptions']);
      alerts.Cancellations = Number(a.groups.Revenue.Cancellations);
    }
  }
  const prefs = records('alerts').find((e) => e.data.User === d.viewer)?.data || {};
  const notices = Object.entries(alerts).filter(([k, v]) => v && prefs[k] !== 'off');
  const summary = notices.map(([k, v]) => k + ' ' + v).join('  •  ');
  useEffect(() => {
    if (!summary || !d.viewer) return;
    rpc('digest', d.boss ? 'founder' : 'team', { Summary: summary }).catch(() =>
      tell('Could not record digest'),
    );
  }, [summary, d.viewer, d.boss]);
  const monthData = useMemo(
    () => (tab === 4 && d.boss && month ? analyze(d, monthRange(month)) : null),
    [tab, d, month],
  );
  const contents = monthData
    ? muse(
        records('muse').map((e) => e.data),
        month,
        monthData,
      )
    : [];
  const list = (items: Entry[]) => (
    <div className="divide-y divide-white/10">
      {items.map((e) => {
        const x = e.data,
          p = e.kind === 'lead' ? (e.registered ? { joined: e.registered, id: '' } : undefined) : lookup(x.Referred);
        return (
          <details key={e.id}>
            <summary>
              {x.Name || x.Description || x.Case || x.Content || x.Code || x.Month} ·{' '}
              {x.Stage || x.Status || x.Platform || x.Review || e.created.slice(0, 10)}{' '}
              {x.Due && ' • ' + x.Due} {x.Owner && ' • ' + owner(x.Owner)}{' '}
              {p && ' • Registered ' + p.joined.slice(0, 10)}
            </summary>
            {e.kind === 'report' ? (
              <Button
                onClick={() => {
                  identify(e.id);
                  show(x.Text);
                }}
              >
                Open snapshot
              </Button>
            ) : (
              <>
                <Grid
                  rows={[
                    {
                      ...x,
                      Owner: owner(x.Owner),
                      ...(x.Referred
                        ? {
                            Account: x.Referred,
                            'First activity': [
                              ...d.taskSummary.clients
                                .filter(([id]) => id === p?.id)
                                .map(([, first]) => first),
                              ...d.quotes.filter((t) => t.worker === p?.id).map((t) => t.at),
                            ].sort()[0],
                          }
                        : {}),
                    },
                  ]}
                />
                <Button onClick={() => begin(e.kind as Kind, x, e.id)}>Edit record</Button>
                {x.File && e.kind === 'muse' && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      run(async () => {
                        const raw = await rpc('file', '', {}, e.id);
                        if (!raw) throw Error('No attachment');
                        download(
                          x.File,
                          new Blob([Uint8Array.from(atob(raw), (s) => s.charCodeAt(0))], {
                            type: 'application/octet-stream',
                          }),
                        );
                      })
                    }
                  >
                    Original file
                  </Button>
                )}
                <h4>Activity history</h4>
                <Activity id={e.id} owner={owner} />
              </>
            )}
          </details>
        );
      })}
    </div>
  );
  const leadPage =
    tab !== 2 && tab !== 9 ? null : page ? (
      <>
        <div className="tools">
          <Button disabled={!offset} onClick={() => move(offset - 50)}>
            Previous
          </Button>
          <span>
            {Math.min(page.total, offset + 1)}–{offset + page.rows.length} of {page.total} leads
          </span>
          <Button disabled={offset + 50 >= page.total} onClick={() => move(offset + 50)}>
            Next
          </Button>
        </div>
        {list(page.rows)}
      </>
    ) : (
      <p>Loading leads…</p>
    );
  const dateTabs = d.boss && [0, 1, 3, 9].includes(tab),
    monthlyTab = [4, 7, 8].includes(tab);
  return (
    <article className="growth">
      <header>
        <small>FRUSTFREEOPS / INTERNAL · UTC</small>
        <h2>Growth & Operations</h2>
        <button
          onClick={() => {
            open(undefined);
            select(9);
          }}
        >
          {summary || 'No active alerts'}
        </button>
      </header>
      <nav>
        {tabs.map(
          (s, i) =>
            (d.boss || [2, 5, 9].includes(i)) && (
              <button
                key={s}
                disabled={pending}
                aria-pressed={tab === i}
                onClick={() => {
                  select(i);
                  open(undefined);
                  tell('');
                }}
              >
                {s}
              </button>
            ),
        )}
        <button disabled={pending} onClick={() => run(reload)}>
          ↻ Refresh
        </button>
      </nav>
      {dateTabs && (
        <div className="tools">
          <select
            aria-label="Period"
            value={period}
            onChange={(e) => {
              choose(e.target.value);
              if (e.target.value !== 'Custom') range(preset(e.target.value));
            }}
          >
            {['Today', 'Last 7 days', 'Last 30 days', 'Current month', 'Previous month', 'Custom'].map(
              (x) => (
                <option key={x}>{x}</option>
              ),
            )}
          </select>
          {dates.map((v, i) => (
            <input
              key={i}
              aria-label={i ? 'Through' : 'From'}
              type="date"
              value={v}
              onChange={(e) => {
                choose('Custom');
                range(dates.map((x, j) => (i === j ? e.target.value : x)));
              }}
            />
          ))}
        </div>
      )}
      {monthlyTab && (
        <input
          aria-label="Reporting month"
          type="month"
          value={month}
          max={day().slice(0, 7)}
          onChange={(e) => {
            if (e.target.value && e.target.value <= day().slice(0, 7)) {
              pick(e.target.value);
              show('');
            }
          }}
        />
      )}
      {msg && <p role="status">{msg}</p>}
      {pending && <p>Working…</p>}
      {edit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(() => save(edit.kind, f, edit.id, file));
          }}
        >
          <h3>
            {edit.id ? 'Edit' : 'Add'} {edit.kind}
          </h3>
          <fieldset disabled={pending}>
            {edit.kind === 'muse' && !edit.id && (
              <label>
                One content item · CSV, XLSX or text PDF · 5 MB
                <input
                  type="file"
                  accept=".csv,.xlsx,.pdf"
                  onChange={(e) => run(() => upload(e.target.files[0]))}
                />
              </label>
            )}
            <div className="fields">
              {forms[edit.kind].map((k) => {
                const props = {
                  value: f[k] || '',
                  required:
                    ([
                      'Month',
                      'Name',
                      'Email',
                      'Description',
                      'Code',
                      'Referrer',
                      'Referred',
                      'Evidence',
                      'Case',
                      'Campaign',
                      'Platform',
                      'Content',
                    ].includes(k) &&
                      !(edit.kind === 'lead' && k === 'Campaign')) ||
                    (edit.kind === 'follow' && k === 'Due'),
                  onChange: (e) => fill({ ...f, [k]: e.target.value }),
                };
                const opts =
                  k === 'Owner'
                    ? d.staff
                    : ['Referrer', 'Referred'].includes(k)
                      ? d.people.map((p) => ({ name: p.id, id: p.id }))
                      : choices[k]?.split('|').map((id) => ({ id, name: id }));
                return (
                  <label key={k}>
                    {k === 'Due' ? 'Due / next follow-up' : k}
                    {props.required ? ' *' : ''}
                    {opts ? (
                      <select {...props}>
                        {!choices[k] && <option value="">Select…</option>}
                        {opts.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                    ) : ['Notes', 'Observations', 'Description', 'Completion notes'].includes(k) ? (
                      <textarea {...props} />
                    ) : (
                      <input
                        {...props}
                        maxLength={2000}
                        type={
                          k === 'Month'
                            ? 'month'
                            : ['Due', 'Last contact', 'Qualified'].includes(k)
                              ? 'date'
                              : k === 'Email'
                                ? 'email'
                                : metrics.includes(k)
                                  ? 'number'
                                  : 'text'
                        }
                        min={metrics.includes(k) ? 0 : undefined}
                      />
                    )}
                  </label>
                );
              })}
            </div>
            <Button type="submit">Save record</Button>{' '}
            <Button type="button" variant="outline" onClick={() => open(undefined)}>
              Cancel
            </Button>
          </fieldset>
        </form>
      ) : invalid && dateTabs ? (
        <p>Choose a valid date range.</p>
      ) : (
        <>
          {tab === 0 && (
            <>
              {Object.entries(a.groups).map(([name, v]) => (
                <section key={name}>
                  <h3>{name}</h3>
                  {cards(v)}
                </section>
              ))}
              <h3>Traffic sources</h3>
              <Grid rows={a.channels} />
            </>
          )}
          {tab === 1 && (
            <>
              <h3>First-touch channels</h3>
              <Grid rows={a.channels} />
              {cards(a.insights)}
              <h3>Campaigns</h3>
              <Grid rows={a.campaigns} />
            </>
          )}
          {tab === 2 && (
            <>
              <div className="tools">
                <Button onClick={() => begin('lead')}>Add lead</Button>
                <input
                  maxLength={200}
                  placeholder="Search leads"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                <select aria-label="Stage" value={stage} onChange={(e) => filter(e.target.value)}>
                  <option value="">All active stages</option>
                  {choices.Stage.split('|').map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                <select aria-label="Sort" value={sort} onChange={(e) => order(e.target.value)}>
                  {['Due', 'Name', 'Stage', 'Category', 'Country'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
                {d.boss && (<Button
                  variant="outline"
                  onClick={() =>
                    run(async () => {
                      await rpc('export', 'lead');
                      const leads: Entry[] = [];
                      let total = 0;
                      do {
                        const result = await rpc('leads', '', { ...request, offset: String(leads.length) });
                        if ((leads.length && result.total !== total) || (result.total && !result.rows.length))
                          throw Error('Lead list changed. Retry export.');
                        total = result.total;
                        leads.push(...result.rows);
                      } while (leads.length < total);
                      if (new Set(leads.map((e) => e.id)).size !== total)
                        throw Error('Lead list changed. Retry export.');
                      download(
                        'leads.csv',
                        new Blob([csv([forms.lead, ...leads.map((e) => forms.lead.map((k) => e.data[k]))])]),
                      );
                    })
                  }
                >
                  Export CSV
                </Button>)}
              </div>
              <p>{due.length + d.leadStats.due} follow-ups due · Archive using Stage</p>
              {leadPage}
            </>
          )}
          {tab === 3 && (
            <>
              <h3>Within-period cohort</h3>
              {Object.entries(a.funnel).map(([k, v]) => (
                <div key={k}>
                  {k} · {v}
                  <div
                    className="bar"
                    style={{
                      width: (100 * (Number(v) || 0)) / Math.max(1, a.funnel['Unique browsers']) + '%',
                    }}
                  />
                </div>
              ))}
              <p>
                Only signups linked to a visiting browser are included. Later stages must occur in this
                window.
              </p>
            </>
          )}
          {tab === 4 && (
            <>
              <Button onClick={() => begin('muse')}>Import or enter Muse report</Button>
              <h3>Muse performance</h3>
              <p>
                {contents.length} content items · {contents.filter((x) => x.Missing !== 'None').length}{' '}
                incomplete. Strongest engagement by campaign:{' '}
                {contents
                  .filter((x) => x.Performance === 'Best')
                  .map((x) => x['Content'])
                  .join(', ') || 'insufficient comparable data'}
                . Site counts repeat within each campaign. Do not sum.
              </p>
              <Grid rows={contents} />
              {list(records('muse').filter((e) => e.data.Month === month))}
            </>
          )}
          {tab === 5 && (
            <>
              <h3>Customer success · current</h3>
              <PagedActivity assign={assignCase} />
              <h4>Tasks, tickets and inactivity</h4>
              <Grid
                rows={cases.map(([k, id]) => ({
                  Issue: k,
                  Account: id,
                  Action: (
                    <button onClick={() => begin('follow', { Case: k + ' • ' + id, Due: day() })}>
                      Assign follow-up
                    </button>
                  ),
                }))}
              />
              {list(records('follow'))}
            </>
          )}
          {tab === 6 && (
            <>
              <Button onClick={() => begin('referral')}>Record referral</Button>
              <p>Review supporting evidence before marking a conversion. Eligibility is advisory only.</p>
              {list(records('referral'))}
            </>
          )}
          {tab === 7 && (
            <>
              <Button
                onClick={() =>
                  run(async () => {
                    const Text = monthly(d, month);
                    const id = await rpc('save', 'report', { Month: month, Text });
                    identify(id);
                    show(Text);
                    await reload();
                  })
                }
              >
                Generate and save
              </Button>
              {list(records('report').filter((e) => e.data.Month === month))}
              {report && (
                <>
                  <div className="tools">
                    <Button
                      onClick={() =>
                        run(async () => {
                          await rpc('export', 'report');
                          window.print();
                        })
                      }
                    >
                      Print / Save PDF
                    </Button>
                    <Button
                      onClick={() =>
                        run(async () => {
                          await rpc('export', 'report');
                          download(month + '.csv', new Blob([csv(report.split('\n').map((t) => [t]))]));
                        })
                      }
                    >
                      CSV
                    </Button>
                    <Button
                      onClick={() => {
                        select(8);
                        begin('decision', { Report: snapshot });
                      }}
                    >
                      Record feedback
                    </Button>
                  </div>
                  <pre>{report}</pre>
                </>
              )}
            </>
          )}
          {tab === 8 && (
            <>
              <Button onClick={() => begin('decision')}>Add decision</Button>
              <h3>Selected month</h3>
              {list(records('decision').filter((e) => e.data.Month === month))}
              <h3>Past decisions</h3>
              {list(records('decision').filter((e) => e.data.Month < month))}
            </>
          )}
          {tab === 9 && (
            <>
              <h3>Digest · enabled topics</h3>
              {Object.keys(alerts).map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    disabled={pending}
                    checked={prefs[k] !== 'off'}
                    onChange={(e) =>
                      run(() => save('alerts', { ...prefs, [k]: e.target.checked ? 'on' : 'off' }))
                    }
                  />{' '}
                  {k} · {alerts[k]}
                </label>
              ))}
              <h3>Due now</h3>
              {list(due)}
              {leadPage}
              <h3>History</h3>
              <h4>Latest 100 events</h4>
              <Grid
                rows={d.history.map((h) => ({
                  At: h.at,
                  Event: h.action,
                  Detail:
                    h.snapshot?.Summary ||
                    h.snapshot?.Stage ||
                    h.snapshot?.Status ||
                    h.snapshot?.Month ||
                    h.snapshot?.kind,
                }))}
              />
            </>
          )}
          {d.boss && dateTabs && (
            <p>
              Unique browsers use a first-party visitor ID. Activity uses sign-ins. Assignments use task
              locks. Renewal share excludes unresolved cycles. Billing through {d.cutoff || '— unavailable'}.
              {!a.covered && 'Partial or unavailable billing period. Billing metrics are hidden.'}
            </p>
          )}
        </>
      )}
    </article>
  );
}

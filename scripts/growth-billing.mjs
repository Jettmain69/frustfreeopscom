// Offline operator utility. Never uses a browser key or writes to settlement tables.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import postgres from 'postgres';
import { z } from 'zod';
const amount = z.number().int().nonnegative().safe();
const batch = z
  .object({
    currency: z.literal('USD'),
    completeFromInception: z.literal(true),
    cutoff: z.string().datetime(),
    events: z.array(
      z
        .object({
          reference: z.string().trim().min(1).max(200),
          member: z.string().uuid().toLowerCase(),
          occurred: z.string().datetime(),
          environment: z.literal('live'),
          archived: z.literal(false),
          event: z.enum(['start', 'renew', 'cancel', 'refund', 'fail']),
          cents: amount,
          monthly_cents: amount,
          promo: z.boolean(),
        })
        .strict(),
    ),
  })
  .strict();
export function validateBatch(input) {
  const data = batch.parse(input),
    refs = new Set(),
    active = new Set(),
    paid = new Map(),
    transitions = new Map();
  if (!data.events.length) throw Error('Missing history');
  const instant = (event) => Date.parse(event.occurred);
  if (Date.parse(data.cutoff) > Date.now()) throw Error('Future coverage');
  for (const e of data.events.sort((a, b) => instant(a) - instant(b))) {
    if (refs.has(e.reference) || Date.parse(e.occurred) > Date.parse(data.cutoff))
      throw Error('Duplicate or out-of-range event');
    refs.add(e.reference);
    if (['start', 'renew', 'cancel'].includes(e.event)) {
      if (transitions.get(e.member) === instant(e)) throw Error('Ambiguous membership transitions');
      transitions.set(e.member, instant(e));
    }
    if (['start', 'renew'].includes(e.event)) {
      if (!e.cents || !e.monthly_cents) throw Error('Missing paid amount or monthly price');
      paid.set(e.member, (paid.get(e.member) || 0n) + BigInt(e.cents));
    }
    if (e.event === 'refund') {
      if (!e.cents || BigInt(e.cents) > (paid.get(e.member) || 0n))
        throw Error('Refund lacks matching paid history');
      paid.set(e.member, paid.get(e.member) - BigInt(e.cents));
    }
    if (e.event === 'start') {
      if (active.has(e.member)) throw Error('Overlapping membership');
      active.add(e.member);
    }
    if (['cancel', 'renew'].includes(e.event) && !active.has(e.member)) throw Error('Incomplete history');
    if (e.event === 'cancel') active.delete(e.member);
  }
  return data;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = validateBatch(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  console.log('Validated events', data.events.length);
  if (process.argv[3] === '--import') {
    if (!process.env.GROWTH_DATABASE_URL) throw Error('Missing reporting database URL');
    const sql = postgres(process.env.GROWTH_DATABASE_URL, { max: 1 });
    try {
      await sql.begin(async (tx) => {
        await tx`select pg_advisory_xact_lock(hashtext('growth.billing'))`;
        const [old] = await tx`select cutoff from growth.coverage`;
        if (old && old.cutoff > new Date(data.cutoff)) throw Error('Coverage cannot go backwards');
        await tx`create temporary table incoming (like growth.billing including constraints) on commit drop`;
        for (let i = 0; i < data.events.length; i += 500)
          await tx`insert into incoming ${tx(data.events.slice(i, i + 500))}`;
        const [conflict] = await tx`select * from growth.billing except select * from incoming limit 1`;
        if (conflict) throw Error('Existing evidence missing or changed');
        const [unknown] =
          await tx`select 1 from incoming i where not exists(select from public.profiles p where p.user_id=i.member) limit 1`;
        if (unknown) throw Error('Unknown member');
        await tx`insert into growth.billing select * from incoming on conflict(reference) do nothing`;
        await tx`insert into growth.coverage values(true,${data.cutoff}) on conflict(singleton) do update set cutoff=excluded.cutoff`;
      });
    } finally {
      await sql.end();
    }
  }
}

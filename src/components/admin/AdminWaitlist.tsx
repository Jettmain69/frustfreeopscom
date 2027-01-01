import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { timestamp } from "@/lib/disputes";

type Entry = { id: string; name: string | null; email: string; phone_country_code: string; phone: string; intro: string; can_work_on: string; experience: string; created_at: string };

/** Everyone on the Door to Opportunities waitlist, in the order they joined. */
export function AdminWaitlist() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-dto-waitlist"],
    queryFn: async () => { const { data, error } = await supabase.rpc("admin_dto_waitlist"); if (error) throw error; return data as unknown as Entry[]; },
  });
  return <div className="pt-5">
    <h2 className="text-xl font-semibold">DTO waitlist{data ? ` (${data.length})` : ""}</h2>
    <p className="mt-1 text-sm text-muted-foreground">Professionals who asked to join Door to Opportunities, oldest first.</p>
    <div className="mt-4">
      {isLoading ? <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading waitlist" />
        : error ? <p role="alert" className="text-sm text-destructive">The waitlist could not be loaded.</p>
        : !data?.length ? <p className="text-sm text-muted-foreground">Nobody has joined the waitlist yet.</p>
        : <ul className="space-y-3">{data.map((w, i) => <li key={w.id} className="rounded-lg border border-border bg-card p-4 text-sm">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><p className="font-semibold">{i + 1}. {w.name ?? "Unknown member"}</p><time className="text-xs text-muted-foreground" dateTime={w.created_at}>{timestamp(w.created_at)}</time></div>
          <p className="mt-1 break-all text-muted-foreground">{w.email} · {w.phone_country_code} {w.phone}</p>
          <dl className="mt-3 space-y-2">
            <div><dt className="text-xs uppercase text-muted-foreground">Introduction</dt><dd className="whitespace-pre-wrap break-words">{w.intro}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">Can work on</dt><dd className="whitespace-pre-wrap break-words">{w.can_work_on}</dd></div>
            <div><dt className="text-xs uppercase text-muted-foreground">Experience so far</dt><dd className="whitespace-pre-wrap break-words">{w.experience}</dd></div>
          </dl>
        </li>)}</ul>}
    </div>
  </div>;
}

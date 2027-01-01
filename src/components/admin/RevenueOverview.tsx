import { useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { money } from "@/lib/currency";

type Period = { commission: number; paid_out: number };
type Revenue = Record<"today" | "week" | "month" | "year" | "all", Period> & { escrow: number };
const PERIODS = [["today", "Today"], ["week", "This Week"], ["month", "This Month"], ["year", "This Year"], ["all", "All Time"]] as const;

const Stat = ({ label, value }: { label: string; value: number }) => (
  <div className="rounded-xl border border-border bg-card/60 p-5 backdrop-blur">
    <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
    <p className="mt-2 text-2xl font-semibold tabular-nums">{money(value)}</p>
  </div>
);

export function RevenueOverview() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-revenue"],
    queryFn: async () => { const { data, error } = await supabase.rpc("admin_revenue_overview"); if (error) throw error; return data as unknown as Revenue; },
  });
  if (isLoading) return <LoaderCircle className="h-6 w-6 animate-spin text-primary" aria-label="Loading revenue" />;
  if (error || !data) return <p role="alert" className="text-sm text-destructive">Revenue could not be loaded.</p>;
  return (
    <div className="space-y-8">
      <section><h2 className="text-xl">Commission earned</h2><p className="mt-1 text-sm text-muted-foreground">Platform fees on tasks with confirmed payment (UTC).</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{PERIODS.map(([k, l]) => <Stat key={k} label={l} value={data[k].commission} />)}</div></section>
      <section><h2 className="text-xl">Funds in escrow</h2><p className="mt-1 text-sm text-muted-foreground">Price of paid tasks that are still open, in progress, submitted or disputed.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"><Stat label="Currently held" value={data.escrow} /></div></section>
      <section><h2 className="text-xl">Paid out to professionals</h2><p className="mt-1 text-sm text-muted-foreground">Completed payout requests (UTC).</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{PERIODS.map(([k, l]) => <Stat key={k} label={l} value={data[k].paid_out} />)}</div></section>
    </div>
  );
}

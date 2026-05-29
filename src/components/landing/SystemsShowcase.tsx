import { motion } from "framer-motion";

export const SystemsShowcase = () => {
  return (
    <section className="relative bg-dark-base text-white py-24 lg:py-32 border-t border-dark-hairline">
      <div className="absolute inset-0 bg-radial-violet opacity-50" />
      <div className="container px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-2xl mx-auto mb-16"
        >
          <span className="text-primary text-xs font-semibold tracking-[0.2em] uppercase mb-3 block">
            Built For You
          </span>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-semibold tracking-tight text-white mb-4">
            Systems & automations we build.
          </h2>
          <p className="text-white/60 text-lg">
            CRM automations, AI agents, onboarding systems, workflow maps, and reporting
            dashboards — built, deployed, and run for you.
          </p>
        </motion.div>


        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          <Tile title="Notion Operations Hub" subtitle="Single source of truth">
            <NotionMock />
          </Tile>
          <Tile title="Workflow Map" subtitle="Process visualization">
            <WorkflowMock />
          </Tile>
          <Tile title="CRM Pipeline" subtitle="Lead & client tracking">
            <KanbanMock />
          </Tile>
          <Tile title="Automation Flow" subtitle="AI + triggers">
            <AutomationMock />
          </Tile>
          <Tile title="Support Inbox" subtitle="Triaged & resolved">
            <InboxMock />
          </Tile>
          <Tile title="Task Board" subtitle="Daily execution">
            <TaskBoardMock />
          </Tile>
        </div>
      </div>
    </section>
  );
};

const Tile = ({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) => (
  <motion.div
    initial={{ opacity: 0, y: 12 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ duration: 0.6 }}
    className="group rounded-2xl bg-dark-card border border-dark-hairline p-5 hover:border-primary/40 hover:shadow-glow-violet transition-all duration-500"
  >
    <div className="rounded-lg bg-black/30 border border-white/5 h-40 p-3 mb-4 overflow-hidden">
      {children}
    </div>
    <div className="flex items-center justify-between">
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <span className="text-[10px] uppercase tracking-wider text-white/40">{subtitle}</span>
    </div>
  </motion.div>
);

const NotionMock = () => (
  <div className="space-y-1.5">
    <div className="h-2 w-1/3 rounded bg-white/30" />
    <div className="h-1.5 w-2/3 rounded bg-white/10" />
    <div className="mt-3 space-y-1">
      {["Finance", "Hiring", "Clients", "SOPs"].map((l) => (
        <div key={l} className="flex items-center gap-2 text-[10px] text-white/60">
          <span className="w-1 h-1 rounded-full bg-primary" />
          <span className="flex-1">{l}</span>
          <span className="text-white/30">·</span>
        </div>
      ))}
    </div>
  </div>
);

const WorkflowMock = () => (
  <svg viewBox="0 0 200 120" className="w-full h-full">
    <g stroke="hsl(252 85% 60% / 0.6)" strokeWidth="1" fill="none">
      <line x1="40" y1="60" x2="90" y2="30" />
      <line x1="40" y1="60" x2="90" y2="90" />
      <line x1="90" y1="30" x2="160" y2="60" />
      <line x1="90" y1="90" x2="160" y2="60" />
    </g>
    {[
      [40, 60],
      [90, 30],
      [90, 90],
      [160, 60],
    ].map(([x, y], i) => (
      <g key={i}>
        <circle cx={x} cy={y} r="10" fill="hsl(252 35% 18%)" stroke="hsl(252 85% 60%)" />
        <circle cx={x} cy={y} r="3" fill="hsl(252 85% 70%)" />
      </g>
    ))}
  </svg>
);

const KanbanMock = () => (
  <div className="grid grid-cols-3 gap-1.5 h-full">
    {["New", "Active", "Won"].map((c) => (
      <div key={c} className="bg-white/5 rounded p-1.5 space-y-1.5">
        <div className="text-[9px] text-white/50">{c}</div>
        <div className="h-3 rounded bg-white/10" />
        <div className="h-3 rounded bg-white/10" />
        {c !== "Won" && <div className="h-3 rounded bg-primary/40" />}
      </div>
    ))}
  </div>
);

const AutomationMock = () => (
  <div className="space-y-2 text-[10px]">
    {[
      "Trigger · New form submission",
      "AI · Qualify lead",
      "Action · Add to CRM",
      "Action · Send welcome email",
    ].map((s, i) => (
      <div key={s} className="flex items-center gap-2">
        <span className="w-5 h-5 rounded bg-primary/20 border border-primary/30 text-primary flex items-center justify-center text-[9px]">
          {i + 1}
        </span>
        <span className="text-white/70 flex-1 truncate">{s}</span>
      </div>
    ))}
  </div>
);

const InboxMock = () => (
  <div className="space-y-1.5">
    {[
      ["Refund · ACME", "5m"],
      ["Onboarding · NewCo", "12m"],
      ["Billing · Studio", "1h"],
      ["Feature req.", "3h"],
    ].map(([t, d]) => (
      <div
        key={t}
        className="flex items-center justify-between px-2 py-1.5 rounded bg-white/5 text-[10px] text-white/70"
      >
        <span className="truncate">{t}</span>
        <span className="text-white/40">{d}</span>
      </div>
    ))}
  </div>
);

const TaskBoardMock = () => (
  <div className="space-y-1.5">
    {[
      ["Process refunds", 100],
      ["Update SOPs", 70],
      ["Investor update", 40],
      ["Pipeline review", 20],
    ].map(([t, p]) => (
      <div key={t as string} className="text-[10px]">
        <div className="flex justify-between mb-0.5">
          <span className="text-white/70 truncate">{t}</span>
          <span className="text-white/40">{p}%</span>
        </div>
        <div className="h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-primary"
            style={{ width: `${p}%` }}
          />
        </div>
      </div>
    ))}
  </div>
);

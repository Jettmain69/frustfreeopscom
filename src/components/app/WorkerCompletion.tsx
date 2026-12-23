import { Link } from "react-router-dom";
import { workerCompletion, type Professional } from "@/lib/worker-completion";
import { Progress } from "@/components/ui/progress";

export function WorkerCompletion({ profile, close }: { profile: Professional; close?: () => void }) {
  const { percent, missing } = workerCompletion(profile);
  const next = missing[0];
  return (
    <section className="my-4 space-y-2 text-sm" aria-live="polite">
      <strong>Professional profile · {percent}% complete</strong>
      <Progress
        aria-valuenow={percent}
        aria-label="Professional profile completion"
        value={percent}
        className="h-2"
      />
      {next && (
        <>
          <p className="text-muted-foreground">Still needed — {missing.map((m) => m.label).join(", ")}</p>
          <Link
            className="text-primary underline"
            to={"/settings#" + next.id}
            onClick={() => {
              close?.();
              document.getElementById(next.id)?.focus();
            }}
          >
            Add {next.label.toLowerCase()}
          </Link>
        </>
      )}
    </section>
  );
}

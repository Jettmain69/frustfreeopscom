import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { z } from "zod";
import { ArrowRight, CheckCircle2, Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { klaviyoSubscribe, type KlaviyoSource } from "@/lib/klaviyo";

const schema = z.object({
  firstName: z
    .string()
    .trim()
    .max(80, "Name must be under 80 characters")
    .optional(),
  email: z
    .string()
    .trim()
    .email("Enter a valid email")
    .max(255, "Email too long"),
});

interface EmailCaptureFormProps {
  source: KlaviyoSource;
  buttonLabel: string;
  showFirstName?: boolean;
  variant?: "card" | "inline" | "footer";
  className?: string;
}

export const EmailCaptureForm = ({
  source,
  buttonLabel,
  showFirstName = true,
  variant = "card",
  className = "",
}: EmailCaptureFormProps) => {
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = schema.safeParse({
      firstName: showFirstName ? firstName : undefined,
      email,
    });
    if (!parsed.success) {
      setError(parsed.error.errors[0]?.message ?? "Invalid input");
      return;
    }
    setLoading(true);
    try {
      await klaviyoSubscribe({
        email: parsed.data.email,
        firstName: parsed.data.firstName,
        source,
      });
      setSuccess(true);
      setFirstName("");
      setEmail("");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className={`flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/10 px-5 py-4 text-white ${className}`}
      >
        <CheckCircle2 className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
        <div>
          <p className="font-medium">Thanks! Check your inbox for the next steps.</p>
          <p className="text-sm text-white/65 mt-1">
            We just sent over your access. If you don't see it, check spam.
          </p>
        </div>
      </motion.div>
    );
  }

  const inputBase =
    "bg-white/[0.04] border-white/15 text-white placeholder:text-white/40 focus-visible:ring-primary";

  if (variant === "footer") {
    return (
      <form onSubmit={handleSubmit} className={`w-full ${className}`}>
        <div className="flex flex-col sm:flex-row gap-2">
          <Input
            type="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            maxLength={255}
            className={inputBase + " flex-1"}
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-md bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition disabled:opacity-60"
          >
            {loading ? "..." : buttonLabel}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-xs text-red-400 mt-2"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
      </form>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={`space-y-3 ${className}`}>
      {showFirstName && (
        <div className="relative">
          <Input
            type="text"
            placeholder="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            maxLength={80}
            className={inputBase + " h-12"}
          />
        </div>
      )}
      <div className="relative">
        <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
        <Input
          type="email"
          placeholder="Email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          maxLength={255}
          className={inputBase + " h-12 pl-9"}
        />
      </div>
      <button
        type="submit"
        disabled={loading}
        className="group relative w-full inline-flex items-center justify-center gap-2 h-12 rounded-xl bg-primary text-primary-foreground font-medium hover:shadow-[0_0_30px_rgba(124,58,237,0.45)] transition-shadow disabled:opacity-60"
      >
        {loading ? "Sending..." : buttonLabel}
        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
      </button>
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="text-sm text-red-400"
          >
            {error}
          </motion.p>
        )}
      </AnimatePresence>
      <p className="text-xs text-white/40 text-center">
        No spam. Unsubscribe anytime.
      </p>
    </form>
  );
};

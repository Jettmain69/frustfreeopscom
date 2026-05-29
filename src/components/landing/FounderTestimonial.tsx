import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { Play, BadgeCheck, ArrowRight, Check } from "lucide-react";
import { trackBookingClick } from "@/lib/analytics";

const CALENDLY_URL = "https://calendly.com/frustfreeopsdiscoverycall/discovery-call";
const VIDEO_SRC = "/testimonials/brad-goh.mp4";

const trustBullets = [
  "Backend operational support",
  "Executive assistance workflows",
  "Customer support systems",
  "Workflow organization",
  "Founder-focused execution",
];

export const FounderTestimonial = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  const handlePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    v.play();
    setPlaying(true);
  };

  return (
    <section className="relative bg-dark-base text-white border-t border-dark-hairline overflow-hidden">
      <div className="absolute inset-0 bg-radial-violet opacity-50 pointer-events-none" />
      <div className="absolute inset-0 bg-grid-dark opacity-[0.15] pointer-events-none" />

      <div className="container px-6 py-24 lg:py-32 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.04] border border-white/10 text-xs text-white/70 mb-6"
        >
          <BadgeCheck className="w-3.5 h-3.5 text-primary" />
          Verified founder testimonial
        </motion.div>

        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* LEFT */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-4xl md:text-5xl lg:text-[3.4rem] font-semibold tracking-tight leading-[1.05] mb-6 text-white">
              Trusted by founders running{" "}
              <span className="text-gradient-purple">high-volume operations.</span>
            </h2>
            <p className="text-lg text-white/65 leading-relaxed mb-8 max-w-xl">
              We help founders remove operational chaos, organize backend systems,
              and build execution layers that actually scale — from customer support
              to workflows, SOPs, and the daily ops behind the business.
            </p>

            <ul className="space-y-3 mb-10">
              {trustBullets.map((b, i) => (
                <motion.li
                  key={b}
                  initial={{ opacity: 0, x: -8 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.08 * i }}
                  className="flex items-center gap-3 text-white/80"
                >
                  <span className="flex-shrink-0 w-5 h-5 rounded-full bg-primary/15 border border-primary/30 flex items-center justify-center">
                    <Check className="w-3 h-3 text-primary" strokeWidth={2.5} />
                  </span>
                  <span className="text-sm">{b}</span>
                </motion.li>
              ))}
            </ul>

            <div className="flex items-center gap-4 p-4 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-sm max-w-md">
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-primary to-primary/40 flex items-center justify-center text-white font-semibold text-lg flex-shrink-0">
                BG
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-white">Brad Goh</span>
                  <BadgeCheck className="w-4 h-4 text-primary" />
                </div>
                <div className="text-xs text-white/55">Founder / CEO</div>
              </div>
            </div>
          </motion.div>

          {/* RIGHT - Video */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="relative"
          >
            <div className="relative group">
              {/* Glow */}
              <div className="absolute -inset-1 rounded-3xl bg-gradient-to-tr from-primary/40 via-primary/10 to-primary/40 blur-2xl opacity-60 group-hover:opacity-90 transition-opacity duration-700" />

              {/* Frame */}
              <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-dark-card shadow-glow-violet transition-transform duration-500 group-hover:-translate-y-1">
                <div className="relative aspect-[9/16] md:aspect-[4/5] bg-black">
                  <video
                    ref={videoRef}
                    src={VIDEO_SRC}
                    className="absolute inset-0 w-full h-full object-cover"
                    playsInline
                    controls={playing}
                    preload="metadata"
                    onPause={() => setPlaying(false)}
                    onPlay={() => setPlaying(true)}
                  />
                  {!playing && (
                    <button
                      onClick={handlePlay}
                      aria-label="Play testimonial"
                      className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/60 via-black/10 to-black/40 group/btn"
                    >
                      <span className="relative flex items-center justify-center">
                        <span className="absolute w-24 h-24 rounded-full bg-primary/30 animate-ping" />
                        <span className="relative w-20 h-20 rounded-full bg-primary flex items-center justify-center shadow-[0_0_40px_rgba(124,58,237,0.6)] transition-transform duration-300 group-hover/btn:scale-110">
                          <Play className="w-8 h-8 text-white ml-1" fill="white" />
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <p className="text-center text-sm text-white/45 mt-5 italic">
              Founder testimonial on operational support and backend execution.
            </p>
          </motion.div>
        </div>

        {/* CTA */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="mt-24 lg:mt-32 max-w-3xl mx-auto text-center"
        >
          <h3 className="text-3xl md:text-4xl font-semibold tracking-tight mb-6 text-white">
            Ready to remove operational chaos{" "}
            <span className="text-gradient-purple">from your business?</span>
          </h3>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href={CALENDLY_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackBookingClick("founder_testimonial", "Book Strategy Call")}
              className="group inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-primary text-primary-foreground font-medium hover:shadow-[0_0_30px_rgba(124,58,237,0.45)] transition-all duration-300"
            >
              Book Strategy Call
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </a>
            <a
              href="#how-it-works"
              className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-white/[0.04] border border-white/15 text-white font-medium hover:bg-white/[0.08] hover:border-white/25 transition-all duration-300"
            >
              See How We Work
            </a>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

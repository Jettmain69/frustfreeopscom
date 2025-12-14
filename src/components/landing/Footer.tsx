import { motion } from "framer-motion";
import { Shield, Lock, AlertCircle } from "lucide-react";

export const Footer = () => {
  return (
    <footer className="py-16 relative border-t border-border/30">
      <div className="container px-6">
        <div className="max-w-4xl mx-auto">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="text-center mb-10"
          >
            <h3 className="text-2xl font-light text-foreground mb-3">FrustFreeOps</h3>
            <p className="text-sm text-muted-foreground/60 mb-4 font-light">
              Premium Backend Operations for Growing Businesses
            </p>
            <a 
              href="mailto:reach@frustfreeops.com" 
              className="text-primary/80 hover:text-primary transition-colors text-sm font-light"
            >
              reach@frustfreeops.com
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="py-8 border-t border-border/30"
          >
            <div className="flex items-start gap-3 justify-center max-w-2xl mx-auto">
              <AlertCircle className="w-4 h-4 text-muted-foreground/40 flex-shrink-0 mt-0.5" strokeWidth={1.5} />
              <p className="text-xs text-muted-foreground/50 text-center leading-relaxed font-light">
                FrustFreeOps does not provide programming, automation development, or technical build services. 
                Our team only performs SOP-based operational execution.
              </p>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="text-center space-y-6 py-8 border-t border-border/30"
          >
            <div className="flex items-center justify-center gap-8">
              <div className="flex items-center gap-2 text-sm text-muted-foreground/50">
                <Shield className="w-4 h-4 text-primary/50" strokeWidth={1.5} />
                <span className="font-light">NDA Protected</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground/50">
                <Lock className="w-4 h-4 text-primary/50" strokeWidth={1.5} />
                <span className="font-light">Confidential</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground/40 max-w-lg mx-auto font-light">
              Access is by private request only. All information shared is protected under comprehensive NDAs.
            </p>
          </motion.div>

          <div className="text-center pt-8 border-t border-border/30">
            <p className="text-xs text-muted-foreground/40 font-light">
              © {new Date().getFullYear()} FrustFreeOps. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

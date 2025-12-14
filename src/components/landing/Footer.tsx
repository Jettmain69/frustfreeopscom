import { motion } from "framer-motion";
import { Shield, Lock, AlertCircle } from "lucide-react";

export const Footer = () => {
  return (
    <footer className="py-12 relative border-t border-border bg-background">
      <div className="container px-6">
        <div className="max-w-4xl mx-auto">
          {/* Logo and tagline */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-8"
          >
            <h3 className="text-2xl font-bold text-foreground mb-2">FrustFreeOps</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Premium Backend Operations for Growing Businesses
            </p>
            <a 
              href="mailto:reach@frustfreeops.com" 
              className="text-primary hover:text-indigo-hover transition-colors text-sm font-medium"
            >
              reach@frustfreeops.com
            </a>
          </motion.div>

          {/* Service Disclaimer */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.08 }}
            className="py-6 border-t border-border"
          >
            <div className="flex items-start gap-3 justify-center max-w-2xl mx-auto">
              <AlertCircle className="w-4 h-4 text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground text-center leading-relaxed">
                FrustFreeOps does not provide programming, automation development, API integrations, 
                or technical build services. Our team only performs SOP-based operational execution.
              </p>
            </div>
          </motion.div>

          {/* Privacy indicators */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.16 }}
            className="text-center space-y-4 py-6 border-t border-border"
          >
            <div className="flex items-center justify-center gap-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Shield className="w-4 h-4 text-primary" />
                <span>NDA Protected</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Lock className="w-4 h-4 text-primary" />
                <span>Confidential</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground max-w-lg mx-auto">
              This service is not available publicly. Access is by private request only. 
              All information shared is protected under comprehensive non-disclosure agreements.
            </p>
          </motion.div>

          {/* Copyright */}
          <div className="text-center pt-6 border-t border-border">
            <p className="text-xs text-muted-foreground">
              © {new Date().getFullYear()} FrustFreeOps. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};
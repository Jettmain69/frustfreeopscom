import { motion } from "framer-motion";
import { Shield, Lock } from "lucide-react";

export const Footer = () => {
  return (
    <footer className="py-12 relative border-t border-border">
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
            <h3 className="text-2xl font-serif text-gradient-gold mb-2">FrustFreeOps</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Premium Backend Operations for 7-8 Figure Businesses
            </p>
            <a 
              href="mailto:reach@frustfreeops.com" 
              className="text-gold hover:text-gold-light transition-colors text-sm"
            >
              reach@frustfreeops.com
            </a>
          </motion.div>

          {/* Disclaimer */}
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="text-center space-y-4 py-8 border-t border-border"
          >
            <div className="flex items-center justify-center gap-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Shield className="w-4 h-4 text-gold" />
                <span>NDA Protected</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Lock className="w-4 h-4 text-gold" />
                <span>Confidential</span>
              </div>
            </div>

            <p className="text-xs text-muted-foreground max-w-lg mx-auto">
              This service is not available publicly. Access is by private request only. 
              All information shared is protected under comprehensive non-disclosure agreements.
            </p>
          </motion.div>

          {/* Copyright */}
          <div className="text-center pt-8 border-t border-border">
            <p className="text-xs text-muted-foreground">
              © {new Date().getFullYear()} Frust Free Ops. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};

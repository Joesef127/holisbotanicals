import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { NAFDAC_REG_NO } from '../../lib/constants';

export const ProstanoneComplianceNotice: React.FC = () => {
  return (
    <section className="border-t border-gray-100 bg-tertiary py-10 px-4 sm:px-6 lg:px-8 text-xs text-text-muted leading-relaxed">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-col sm:flex-row items-start gap-4">
          <ShieldAlert className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="space-y-2">
            <p>
              <strong>Regulatory &amp; Healthcare Guidance:</strong> Prostanone is a 100% herbal dietary
              supplement designed to support prostate and urinary wellness in men. It is registered with
              the National Agency for Food and Drug Administration and Control (NAFDAC Reg. No.{' '}
              {NAFDAC_REG_NO}).
            </p>
            <p>
              Prostanone is intended for general nutritional and botanical wellness support. It is not
              intended to diagnose, treat, cure or prevent any disease and is not a substitute for
              professional medical diagnosis or clinical treatment. If you are taking prescription
              medicines or have an existing medical condition, please consult a qualified healthcare
              provider before starting any new supplement routine. Customer experiences are individual
              and results may vary.
            </p>
            <p className="text-[11px] text-text-muted">
              Distributed by Holis Botanical Gardens. Made in compliance with Good Manufacturing Practices (GMP).
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProstanoneComplianceNotice;

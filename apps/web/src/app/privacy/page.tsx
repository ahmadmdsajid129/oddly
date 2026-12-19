"use client";

import React from "react";
import { InfoHeader } from "@/components/ui/InfoHeader";
import { Shield, AlertTriangle } from "lucide-react";

export default function PrivacyPage() {
  return (
    <main className="min-h-screen text-ink flex flex-col p-4 sm:p-6 max-w-3xl mx-auto pb-16">
      {/* Header */}
      <InfoHeader title="Privacy Notice" kind="help" />

      <div className="space-y-6">
        {/* Lawyer Review Required Notice */}
        <div className="p-3.5 rounded-m bg-sun border-2 border-ink flex items-center gap-3 text-ink text-xs font-display font-bold shadow-sticker">
          <AlertTriangle className="w-5 h-5 flex-shrink-0 text-coral stroke-[2.5]" />
          <span>
            Notice: Draft policy for platform launch — lawyer review required before commercial
            scale.
          </span>
        </div>

        <div className="p-6 sm:p-8 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-6 leading-relaxed">
          <div className="space-y-2 border-b-2 border-dashed border-ink pb-4">
            <div className="flex items-center gap-2 text-ink font-display font-bold text-xs uppercase tracking-wider">
              <Shield className="w-4 h-4 text-violet stroke-[2.5]" />
              <span>Digital Personal Data Protection (DPDP) Act 2023 Compliant</span>
            </div>
            <h2 className="font-display text-2xl font-extrabold text-ink">
              OmeTwin Privacy Notice &amp; Data Principles
            </h2>
            <p className="text-caption font-display font-bold text-muted">
              Last updated: December 2026
            </p>
          </div>

          <section className="space-y-3">
            <h3 className="font-display text-base font-extrabold text-ink">
              1. Zero Plaintext Email Storage
            </h3>
            <p className="font-body text-sm text-muted leading-relaxed">
              When you sign in using Google OAuth, OmeTwin generates a one-way cryptographic SHA-256
              hash of your email. Your actual email address is discarded immediately from memory and
              is <strong>never stored</strong> in our databases. We have no way to spam, email,
              sell, or disclose your contact information.
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="font-display text-base font-extrabold text-ink">
              2. Data Minimisation by Design
            </h3>
            <p className="font-body text-sm text-muted leading-relaxed">
              We collect strictly the minimum data required to facilitate game matches:
            </p>
            <ul className="list-disc pl-5 font-body text-sm text-muted space-y-1">
              <li>Your daily 5 question picks.</li>
              <li>Private Orbit stickers, preset messages, read status, text consent and safety reports. When free-text conversation is enabled, messages are checked on the server before delivery. Reports include up to 20 relevant recent messages for authorized moderation.</li>
              <li>
                Optional personal workshop choices, past-answer guesses and private time capsule
                notes. They are available in your data export and are removed with account erasure.
              </li>
              <li>
                Your approximate geographic region (coarse city level, never fine GPS or lat/long
                coordinates).
              </li>
              <li>An ephemeral device session token stored on your device.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h3 className="font-display text-base font-extrabold text-ink">
              3. Data Retention &amp; Auto-Purging
            </h3>
            <p className="font-body text-sm text-muted leading-relaxed">
              Guest submissions are anonymised and disassociated after 30 days. Daily pairing
              candidate sets are purged automatically upon drop closure at 07:00 IST.
              Free-text conversation messages expire after 30 days and reported conversation evidence expires after 90 days through scheduled cleanup. Preset interactions are retained with your Orbit history and can be removed through account erasure.
            </p>
          </section>

          <section className="space-y-3">
            <h3 className="font-display text-base font-extrabold text-ink">
              4. Your DPDP Data Rights
            </h3>
            <p className="font-body text-sm text-muted leading-relaxed">
              Under India&apos;s DPDP Act 2023 and global privacy frameworks, you have full
              ownership of your data:
            </p>
            <ul className="list-disc pl-5 font-body text-sm text-muted space-y-1">
              <li>
                <strong>Right to Access &amp; Portability:</strong> Export a machine-readable JSON
                archive of all your picks and twin history directly from the Me &amp; Settings
                screen.
              </li>
              <li>
                <strong>Right to Erasure:</strong> Permanently erase your account and all associated
                submissions with one click.
              </li>
              <li>
                <strong>Right to Grievance Redressal:</strong> Contact our designated DPDP Grievance
                Officer (details below).
              </li>
            </ul>
          </section>

          <section className="space-y-3 border-t-[1.5px] border-ink/20 pt-4">
            <h3 className="font-display text-base font-extrabold text-ink">
              5. DPDP Grievance Officer
            </h3>
            <p className="font-body text-sm text-muted leading-relaxed">
              In accordance with the Digital Personal Data Protection (DPDP) Act, 2023 and
              Information Technology Rules, you may contact our Grievance Officer for any data
              privacy, consent withdrawal, or erasure requests:
            </p>
            <div className="p-3.5 rounded-m bg-cream border-[1.5px] border-ink text-xs font-body text-ink space-y-1">
              <div>
                <strong>Designation:</strong> Data Protection &amp; Grievance Officer, OmeTwin
              </div>
              <div>
                <strong>Email:</strong> grievance@oddly.app (CC: privacy@oddly.app)
              </div>
              <div>
                <strong>Response SLA:</strong> Acknowledgement within 24 hours; resolution within 7
                working days
              </div>
              <div>
                <strong>Location:</strong> Bengaluru, Karnataka, India
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

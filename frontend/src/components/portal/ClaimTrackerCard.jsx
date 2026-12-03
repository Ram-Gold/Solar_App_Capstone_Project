import { Info, Check, AlertTriangle } from 'lucide-react'
import {
  CUSTOMER_CLAIM_STEPS,
  formatDate,
  getClaimStatusMeta,
  getCustomerClaimStepIndex,
} from '../../lib/warrantyUtils'

/**
 * Warranty claim card featuring a 3-step Baymard-style lifecycle stepper,
 * explicit declined/cannot-resubmit notice, Fault Evidence thumbnails,
 * and store technician response callout.
 */
export default function ClaimTrackerCard({ claim }) {
  const statusMeta = getClaimStatusMeta(claim.status)
  const activeStep = getCustomerClaimStepIndex(claim.status)
  const isRejected = claim.status === 'rejected'
  const evidenceUrls = Array.isArray(claim.media_urls)
    ? claim.media_urls.filter((url) => typeof url === 'string' && /^https?:\/\/\S+/i.test(url.trim()))
    : []

  return (
    <article className="p-5 rounded-2xl bg-jds-surface-container-lowest dark:bg-jds-surface border border-jds-outline-variant/50 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-jds-outline-variant/30">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-mono text-xs font-extrabold text-jds-primary">
            TICKET #{String(claim.id || '').slice(0, 8).toUpperCase()}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusMeta.color}`}>
            {statusMeta.label}
          </span>
        </div>
        <span className="text-xs text-jds-on-surface-variant">
          Filed {formatDate(claim.created_at)}
        </span>
      </div>

      {/* 3-Step Lifecycle Progress Indicator */}
      {!isRejected ? (
        <div
          aria-label="Claim progress"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-xl bg-jds-surface border border-jds-outline-variant/35"
        >
          {CUSTOMER_CLAIM_STEPS.map((step, idx) => {
            const isDone = idx < activeStep || (activeStep === 2 && idx === 2)
            const isCurrent = idx === activeStep && activeStep < 2
            return (
              <div
                key={step.id}
                className={`flex items-center gap-2 text-xs ${isCurrent
                  ? 'font-bold text-jds-on-surface'
                  : isDone
                    ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                    : 'font-medium text-jds-on-surface-variant/70'
                  }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold shrink-0 ${isDone
                    ? 'bg-emerald-600 text-white'
                    : isCurrent
                      ? 'bg-jds-primary-container text-jds-on-primary-fixed'
                      : 'bg-jds-surface-container-high text-jds-on-surface-variant'
                    }`}
                >
                  {isDone ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                </span>
                <span>{step.label}</span>
              </div>
            )
          })}
        </div>
      ) : (
        <div
          role="status"
          className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs space-y-1"
        >
          <div className="font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Warranty Claim Declined — Cannot Resubmit</span>
          </div>
          <p className="text-jds-on-surface-variant leading-relaxed pl-5">
            Only one warranty claim is allowed per purchased solar unit, so this claim cannot be resubmitted. Chargeable bench evaluation and repairs remain available at our Quiapo Showroom (Manila) and Cavite Distribution Hub under JD Solar&apos;s Paid Repair Policy.
          </p>
        </div>
      )}

      <div className="text-xs space-y-1.5">
        <div className="font-bold text-sm text-jds-on-surface">
          {claim.product_name}
        </div>
        <div className="text-jds-on-surface-variant">
          Symptom: <strong className="text-jds-on-surface">{claim.issue_category}</strong>
        </div>
        <p className="text-jds-on-surface-variant bg-jds-surface p-3 rounded-xl border border-jds-outline-variant/35 whitespace-pre-line leading-relaxed">
          &ldquo;{claim.description}&rdquo;
        </p>
      </div>

      {evidenceUrls.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-jds-on-surface-variant">
            Fault Evidence ({evidenceUrls.length} {evidenceUrls.length === 1 ? 'photo' : 'photos'})
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {evidenceUrls.map((url, idx) => (
              <a
                key={`${url}-${idx}`}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block aspect-4/3 rounded-xl overflow-hidden bg-jds-surface-container border border-jds-outline-variant/35 hover:border-jds-primary transition-colors"
                aria-label={`View Fault Evidence photo ${idx + 1}`}
              >
                <img
                  src={url}
                  alt={`Fault Evidence ${idx + 1} for ${claim.product_name || 'warranty claim'}`}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </a>
            ))}
          </div>
        </div>
      )}

      {claim.staff_notes && (
        <div className={`p-3.5 rounded-xl border text-xs space-y-1 ${isRejected
          ? 'bg-rose-500/5 border-rose-500/20'
          : 'bg-jds-secondary/10 border-jds-secondary/20'
          }`}>
          <div className={`font-bold flex items-center gap-1.5 ${isRejected ? 'text-rose-700 dark:text-rose-400' : 'text-jds-secondary'}`}>
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>{isRejected ? 'Reason for Decline (Store Technician)' : 'Note from Store Technician'}</span>
          </div>
          <div className="text-jds-on-surface font-medium pl-5 whitespace-pre-line">
            {claim.staff_notes}
          </div>
        </div>
      )}
    </article>
  )
}

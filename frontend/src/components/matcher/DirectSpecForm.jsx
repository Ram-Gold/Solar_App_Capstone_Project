// Single-screen direct-entry specification form for the Product Matcher (ADR-0009)
import { useState } from 'react'
import { ChevronRight, RotateCcw } from 'lucide-react'
import {
  validateMatcherCriteria,
  sanitizeMatcherCriteria,
} from './matcherConfig'
import MatcherCriteriaFields from './MatcherCriteriaFields'
import MatchResultsPanel from './MatchResultsPanel'
import QuoteModal from '../QuoteModal'

export default function DirectSpecForm({
  criteria,
  onCriteriaChange,
  matchResult,
  catalogBounds,
  onConsultAssistant,
  onRestart,
}) {
  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [inquireTarget, setInquireTarget] = useState(null)

  const { wattageError, quantityError, budgetError, hasError } =
    validateMatcherCriteria(criteria, catalogBounds)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (hasError) return
    onCriteriaChange(sanitizeMatcherCriteria(criteria, catalogBounds))
    setHasSubmitted(true)
  }

  if (hasSubmitted) {
    return (
      <>
        <MatchResultsPanel
          criteria={sanitizeMatcherCriteria(criteria, catalogBounds)}
          matchResult={matchResult}
          onAdjustSpecs={() => setHasSubmitted(false)}
          onConsultAssistant={onConsultAssistant}
          onInquireProduct={(product, quantity) =>
            setInquireTarget({ product, quantity })
          }
          onRestart={() => {
            setHasSubmitted(false)
            if (onRestart) onRestart()
          }}
        />
        <QuoteModal
          isOpen={Boolean(inquireTarget)}
          onClose={() => setInquireTarget(null)}
          product={inquireTarget?.product}
          initialMode="inquire"
          initialQuantity={inquireTarget?.quantity || 1}
        />
      </>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex-1 flex flex-col justify-between space-y-6"
    >
      <div className="space-y-6">
        <div className="pb-3 border-b border-neutral-100 dark:border-neutral-800">
          <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            Tell us what you need
          </h2>
          <p className="text-xs sm:text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            Select your specifications below, or hover any help icon for guidance.
          </p>
        </div>

        <MatcherCriteriaFields
          criteria={criteria}
          onCriteriaChange={onCriteriaChange}
          catalogBounds={catalogBounds}
          idPrefix="direct"
          variant="matcher"
          wattageError={wattageError}
          quantityError={quantityError}
          budgetError={budgetError}
        />
      </div>

      {/* Form Footer with Reset Fields & Submit */}
      <div className="flex items-center justify-between gap-3 pt-4 mt-auto border-t border-neutral-100 dark:border-neutral-800">
        {onRestart ? (
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200 cursor-pointer py-2 px-3 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <RotateCcw className="size-3.5" />
            <span>Reset fields</span>
          </button>
        ) : (
          <div />
        )}

        <button
          type="submit"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-100 text-xs font-semibold shadow-xs transition-all duration-200 active:scale-[0.98] cursor-pointer"
        >
          <span>Submit</span>
          <ChevronRight className="size-3.5" />
        </button>
      </div>
    </form>
  )
}

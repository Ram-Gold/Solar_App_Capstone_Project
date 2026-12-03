import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  HiOutlineXMark,
  HiOutlineSparkles,
  HiOutlineArrowRight,
  HiOutlineArrowLeft,
  HiOutlineExclamationTriangle,
  HiOutlineArrowPath,
} from 'react-icons/hi2'
import { matchSolarProducts, getCatalogBounds } from '../lib/multiCriteriaMatcher'
import useModalBehavior from '../hooks/useModalBehavior'
import {
  INITIAL_MATCHER_CRITERIA,
  formatPriceRange,
  formatEstimatedTotal,
  validateMatcherCriteria,
  sanitizeMatcherCriteria,
} from './matcher/matcherConfig'
import MatcherCriteriaFields from './matcher/MatcherCriteriaFields'
import MatchBreakdownPopover from './matcher/MatchBreakdownPopover'
import QuoteModal from './QuoteModal'

export default function MultiCriteriaMatchModal({ isOpen, onClose, products = [] }) {
  const { backdropProps } = useModalBehavior({ isOpen, onClose })
  const bounds = useMemo(() => getCatalogBounds(products), [products])

  const [hasSubmitted, setHasSubmitted] = useState(false)
  const [criteria, setCriteria] = useState(INITIAL_MATCHER_CRITERIA)
  const [inquireTarget, setInquireTarget] = useState(null)

  const sanitizedCriteria = useMemo(
    () => sanitizeMatcherCriteria(criteria, bounds),
    [criteria, bounds]
  )
  const safeQuantity = sanitizedCriteria.quantity

  const matchResult = useMemo(() => {
    return matchSolarProducts(
      products,
      {
        location: sanitizedCriteria.location,
        formFactor: sanitizedCriteria.formFactor,
        mounting: sanitizedCriteria.mounting,
        powerNeeds: sanitizedCriteria.powerNeeds,
        quantity: safeQuantity,
        budget: sanitizedCriteria.budget,
        budgetMode: sanitizedCriteria.budgetMode,
      },
      {
        threshold: 0.70,
        limit: 6,
        unlistedLimit: 4,
        separateUnlisted: true,
        catalogBounds: bounds,
      }
    )
  }, [products, sanitizedCriteria, safeQuantity, bounds])

  const { wattageError, quantityError, budgetError, hasError } =
    validateMatcherCriteria(criteria, bounds)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (hasError) return
    setCriteria((prev) => sanitizeMatcherCriteria(prev, bounds))
    setHasSubmitted(true)
  }

  const handleReset = () => {
    setCriteria(INITIAL_MATCHER_CRITERIA)
    setHasSubmitted(false)
  }

  const handleInquireProduct = (product) => {
    setInquireTarget({ product, quantity: safeQuantity })
    onClose()
  }

  return (
    <>
      <QuoteModal
        isOpen={Boolean(inquireTarget)}
        onClose={() => setInquireTarget(null)}
        product={inquireTarget?.product}
        initialMode="inquire"
        initialQuantity={inquireTarget?.quantity || 1}
      />

      {isOpen && (
        <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          {...backdropProps}
          className="fixed inset-0 bg-jds-on-surface/40 backdrop-blur-md transition-opacity"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-4xl bg-jds-surface rounded-2xl shadow-2xl border border-jds-outline-variant/30 overflow-hidden z-10 flex flex-col max-h-[92vh] font-inter"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-jds-outline-variant/20 bg-jds-surface-container-lowest">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-jds-primary/10 flex items-center justify-center text-jds-primary">
                <HiOutlineSparkles className="size-6" />
              </div>
              <div>
                <h2 className="text-title-lg font-bold text-jds-on-surface">
                  {hasSubmitted ? 'Your best matches' : 'Find your solar light'}
                </h2>
                <p className="text-body-sm text-jds-on-surface-variant">
                  {hasSubmitted
                    ? 'Here are the closest matches based on your answers.'
                    : 'Select your specifications below, or hover any help icon for guidance.'}
                </p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-jds-on-surface-variant hover:text-jds-on-surface hover:bg-jds-surface-container-high rounded-full transition-colors cursor-pointer"
              aria-label="Close modal"
            >
              <HiOutlineXMark className="size-6" />
            </button>
          </div>

          {/* Body */}
          {!hasSubmitted ? (
            <form onSubmit={handleSubmit} noValidate className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6">
                <MatcherCriteriaFields
                  criteria={criteria}
                  onCriteriaChange={setCriteria}
                  catalogBounds={bounds}
                  idPrefix="modal"
                  variant="modal"
                  wattageError={wattageError}
                  quantityError={quantityError}
                  budgetError={budgetError}
                />
              </div>

              {/* Form Footer */}
              <div className="px-6 py-3.5 border-t border-jds-outline-variant/20 bg-jds-surface-container-lowest flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-jds-surface-container-high hover:bg-jds-surface-container-highest text-jds-on-surface rounded-xl text-label-sm font-bold transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setCriteria(INITIAL_MATCHER_CRITERIA)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-jds-on-surface-variant hover:text-jds-on-surface hover:bg-jds-surface-container-high rounded-xl text-label-sm font-semibold transition-colors cursor-pointer"
                  >
                    <HiOutlineArrowPath className="size-4" />
                    <span>Reset fields</span>
                  </button>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-jds-primary hover:bg-jds-primary/90 text-white rounded-xl text-label-sm font-bold transition-colors cursor-pointer"
                >
                  <span>Submit</span>
                  <HiOutlineArrowRight className="size-4" />
                </button>
              </div>
            </form>
          ) : (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {matchResult.budgetFeedback?.belowMinimumBudget && (
                  <div
                    role="alert"
                    className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-jds-on-surface"
                  >
                    <HiOutlineExclamationTriangle className="size-5 text-jds-primary shrink-0 mt-0.5" />
                    <div className="space-y-0.5 tabular-nums">
                      <div className="font-bold">Budget is below our lowest-priced solar light</div>
                      <p className="text-jds-on-surface-variant">
                        Your budget of ₱{matchResult.budgetFeedback.effectiveUnitBudget?.toLocaleString()} per unit is below our lowest-priced light at ₱
                        {matchResult.budgetFeedback.lowestUnitPrice?.toLocaleString()} each. Here are the closest options by price.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {matchResult.matches.map((item, index) => {
                    const product = item.product
                    const isTopPick = index === 0 && item.matchPercentage >= 80

                    return (
                      <div
                        key={product.id}
                        className="p-4 rounded-2xl bg-white border border-jds-outline-variant/30 hover:border-jds-primary shadow-xs transition-all flex flex-col justify-between group"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2 gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <MatchBreakdownPopover
                                label={`${item.matchPercentage}% match`}
                                details={item.breakdownDetails}
                                variant="modal"
                                badgeClassName={`text-label-sm font-extrabold px-2.5 py-0.5 rounded-full border tabular-nums ${
                                  item.matchPercentage >= 85
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : item.matchPercentage >= 70
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-50 text-slate-700 border-slate-200'
                                }`}
                              />
                              {isTopPick && !item.compromise?.hasCompromise && (
                                <span className="text-[11px] bg-jds-primary-container text-jds-on-primary-container px-2 py-0.5 rounded-full font-bold">
                                  Best fit
                                </span>
                              )}
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <span className="text-label-md font-bold text-jds-primary block">
                                {product.price_range ? formatPriceRange(product.price_range) : 'Ask for price'}
                              </span>
                              {safeQuantity > 1 && item.totalPriceInfo?.hasPrice && (
                                <span className="text-[10px] font-semibold text-jds-on-surface-variant block">
                                  Total: {formatEstimatedTotal(item.totalPriceInfo)}
                                </span>
                              )}
                            </div>
                          </div>

                          <Link
                            to={`/product/${product.id}`}
                            onClick={onClose}
                            className="block group/title mb-3"
                          >
                            <h4 className="text-label-lg font-bold text-jds-on-surface group-hover/title:text-jds-primary transition-colors line-clamp-1">
                              {product.name}
                            </h4>
                          </Link>

                          <div className="flex flex-wrap gap-1.5 mb-4 text-[11px]">
                            <span className="bg-jds-surface-container-high px-2 py-0.5 rounded-md text-jds-on-surface font-semibold tabular-nums">
                              {product.watt}W
                            </span>
                            <span className="bg-jds-surface-container-high px-2 py-0.5 rounded-md text-jds-on-surface">
                              {item.inferredSpecs?.formFactorLabel}
                            </span>
                            <span className="bg-jds-surface-container-high px-2 py-0.5 rounded-md text-jds-on-surface">
                              {product.waterproof_grade || 'IP65'}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleInquireProduct(product)}
                          className="w-full flex items-center justify-center gap-1.5 text-label-sm font-bold py-2 px-3 rounded-xl bg-jds-primary/10 text-jds-primary hover:bg-jds-primary hover:text-white transition-all text-center cursor-pointer"
                        >
                          <span>Inquire this</span>
                          <HiOutlineArrowRight className="text-sm" />
                        </button>
                      </div>
                    )
                  })}
                </div>

                {matchResult.unlistedMatches?.length > 0 && (
                  <div className="space-y-3 pt-2 border-t border-jds-outline-variant/25">
                    <div className="text-label-md font-bold text-jds-on-surface">
                      Price upon inquiry ({matchResult.unlistedMatches.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {matchResult.unlistedMatches.map((item) => {
                        const p = item.product
                        return (
                          <div
                            key={p.id}
                            className="p-3.5 rounded-xl bg-jds-surface-container-lowest border border-jds-outline-variant/30 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <Link
                                to={`/product/${p.id}`}
                                onClick={onClose}
                                className="text-xs font-bold text-jds-on-surface hover:text-jds-primary transition-colors block truncate"
                              >
                                {p.name}
                              </Link>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-jds-on-surface-variant tabular-nums">
                                <span>{p.watt}W</span>
                                <span>·</span>
                                <span>{item.inferredSpecs?.formFactorLabel}</span>
                                <MatchBreakdownPopover
                                  label={`${Math.round((item.technicalScore ?? item.compositeScore) * 100)}% fit`}
                                  details={item.breakdownDetails}
                                  variant="modal"
                                  badgeClassName="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-jds-surface-container-high text-jds-on-surface border border-jds-outline-variant/30"
                                />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleInquireProduct(p)}
                              className="shrink-0 text-xs font-bold text-jds-primary hover:underline cursor-pointer"
                            >
                              Inquire this
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Results Footer */}
              <div className="px-6 py-3.5 border-t border-jds-outline-variant/20 bg-jds-surface-container-lowest flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHasSubmitted(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-jds-surface-container-high hover:bg-jds-surface-container-highest text-jds-on-surface rounded-xl text-label-sm font-bold transition-colors cursor-pointer"
                  >
                    <HiOutlineArrowLeft className="size-4" />
                    <span>Edit answers</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-jds-on-surface-variant hover:text-jds-on-surface hover:bg-jds-surface-container-high rounded-xl text-label-sm font-semibold transition-colors cursor-pointer"
                  >
                    <HiOutlineArrowPath className="size-4" />
                    <span>Start over</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-jds-primary hover:bg-jds-primary/90 text-white rounded-xl text-label-sm font-bold transition-colors cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
      )}
    </>
  )
}

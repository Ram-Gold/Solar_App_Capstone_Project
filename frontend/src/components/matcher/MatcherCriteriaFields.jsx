// Shared 3-column x 2-row dropdown, tooltip, and numeric criteria form fields (ADR-0009)
// Used by both DirectSpecForm (/match) and MultiCriteriaMatchModal (/browse).
import { ChevronDown } from 'lucide-react'
import {
  LOCATIONS,
  FORM_FACTORS,
  MOUNTING_OPTIONS,
  BUDGET_PRESETS,
  QUANTITY_PRESETS,
  QUANTITY_BOUNDS,
  getBudgetBounds,
  getWattageBounds,
} from './matcherConfig'
import NumericCriterionInput from './NumericCriterionInput'
import FieldTooltip from './FieldTooltip'

const LOCATION_TOOLTIP_ITEMS = LOCATIONS.map((loc) => ({
  label: loc.label,
  detail: `${loc.desc} Typically ${loc.recommendedWatt}W.`,
}))

const FORM_FACTOR_TOOLTIP_ITEMS = FORM_FACTORS.map((ff) => ({
  label: ff.label,
  detail: ff.sunPrompt ? `${ff.sunPrompt}. ${ff.desc}` : ff.desc,
}))

const MOUNTING_TOOLTIP_ITEMS = MOUNTING_OPTIONS.map((m) => ({
  label: m.label,
  detail: m.desc,
}))

export default function MatcherCriteriaFields({
  criteria,
  onCriteriaChange,
  catalogBounds,
  idPrefix = 'direct',
  variant = 'matcher', // 'matcher' | 'modal'
  wattageError = '',
  quantityError = '',
  budgetError = '',
}) {
  const isModal = variant === 'modal'
  const safeQuantity =
    typeof criteria.quantity === 'number' &&
    Number.isInteger(criteria.quantity) &&
    criteria.quantity >= 1
      ? criteria.quantity
      : 1
  const budgetMode = criteria.budgetMode === 'total' ? 'total' : 'unit'

  const powerPresets = [
    ...(catalogBounds?.powerPresets || [100, 150, 200, 300, 400, 500, 600, 800]),
    { label: 'Any', value: 'any' },
  ]

  const budgetPresets =
    budgetMode === 'total' && safeQuantity > 1
      ? [
          { label: `₱${(1500 * safeQuantity).toLocaleString()}`, value: 1500 * safeQuantity },
          { label: `₱${(2500 * safeQuantity).toLocaleString()}`, value: 2500 * safeQuantity },
          { label: `₱${(3500 * safeQuantity).toLocaleString()}`, value: 3500 * safeQuantity },
          { label: 'Any', value: 'any' },
        ]
      : catalogBounds?.budgetPresets || BUDGET_PRESETS

  const currentBudgetBounds = getBudgetBounds(budgetMode)
  const wattageBounds = getWattageBounds(catalogBounds)
  const wattageMaxLength = Math.max(5, String(wattageBounds.max).length + 1)
  const quantityMaxLength = String(QUANTITY_BOUNDS.max).length + 1

  const handleBudgetModeSwitch = (nextMode) => {
    if (nextMode === budgetMode) return
    if (
      typeof criteria.budget !== 'number' ||
      !Number.isInteger(criteria.budget) ||
      criteria.budget < currentBudgetBounds.min ||
      criteria.budget > currentBudgetBounds.max
    ) {
      onCriteriaChange({ ...criteria, budgetMode: nextMode })
      return
    }
    const nextBounds = getBudgetBounds(nextMode)
    const converted =
      nextMode === 'total'
        ? Math.min(nextBounds.max, Math.round(criteria.budget * safeQuantity))
        : Math.max(nextBounds.min, Math.round(criteria.budget / safeQuantity))
    onCriteriaChange({ ...criteria, budgetMode: nextMode, budget: converted })
  }

  const labelClasses = isModal
    ? 'block text-label-md font-bold text-jds-on-surface'
    : 'block text-xs font-semibold text-neutral-900 dark:text-white'

  const selectClasses = isModal
    ? 'w-full h-10 appearance-none rounded-xl bg-white border border-jds-outline-variant/60 px-3.5 pr-9 text-sm font-medium text-jds-on-surface outline-none transition-all focus:border-jds-primary focus:ring-2 focus:ring-jds-primary/20 cursor-pointer'
    : 'w-full h-10 appearance-none rounded-xl bg-white dark:bg-neutral-900 border border-neutral-200/90 dark:border-neutral-700 px-3.5 pr-9 text-sm font-medium text-neutral-900 dark:text-white outline-none transition-all focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 cursor-pointer'

  const chevronClasses = isModal
    ? 'size-4 text-jds-on-surface-variant pointer-events-none absolute right-3 top-1/2 -translate-y-1/2'
    : 'size-4 text-neutral-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2'

  const dividerClasses = isModal
    ? 'border-t border-jds-outline-variant/25'
    : 'border-t border-neutral-100 dark:border-neutral-800'

  return (
    <div className="space-y-6">
      {/* Row 1: Dropdown Criteria (Location, Light Style, Mounting) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <div className="min-h-[22px] flex items-center gap-1.5">
            <label htmlFor={`${idPrefix}-location`} className={labelClasses}>
              Location
            </label>
            <FieldTooltip
              label="Location"
              description="Sets the lighting environment and suggests a starting wattage until you edit it."
              items={LOCATION_TOOLTIP_ITEMS}
              variant={variant}
            />
          </div>
          <div className="relative">
            <select
              id={`${idPrefix}-location`}
              value={criteria.location}
              onChange={(e) => {
                const nextId = e.target.value
                const loc = LOCATIONS.find((l) => l.id === nextId)
                if (!loc) return
                onCriteriaChange({
                  ...criteria,
                  location: nextId,
                  ...(criteria.wattageManuallyEdited
                    ? {}
                    : { powerNeeds: loc.recommendedWatt }),
                })
              }}
              className={selectClasses}
            >
              {LOCATIONS.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.label}
                </option>
              ))}
            </select>
            <ChevronDown className={chevronClasses} aria-hidden="true" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="min-h-[22px] flex items-center gap-1.5">
            <label htmlFor={`${idPrefix}-form-factor`} className={labelClasses}>
              Light Style
            </label>
            <FieldTooltip
              label="Light Style"
              description="Choose based on sunlight exposure directly above the installation point."
              items={FORM_FACTOR_TOOLTIP_ITEMS}
              variant={variant}
            />
          </div>
          <div className="relative">
            <select
              id={`${idPrefix}-form-factor`}
              value={criteria.formFactor || 'any'}
              onChange={(e) => {
                const nextId = e.target.value
                if (!FORM_FACTORS.some((f) => f.id === nextId)) return
                onCriteriaChange({ ...criteria, formFactor: nextId })
              }}
              className={selectClasses}
            >
              {FORM_FACTORS.map((ff) => (
                <option key={ff.id} value={ff.id}>
                  {ff.label}
                </option>
              ))}
            </select>
            <ChevronDown className={chevronClasses} aria-hidden="true" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="min-h-[22px] flex items-center gap-1.5">
            <label htmlFor={`${idPrefix}-mounting`} className={labelClasses}>
              Mounting
            </label>
            <FieldTooltip
              label="Mounting"
              description="Select whether the light installs on a pole or on a wall, fence, or gate."
              items={MOUNTING_TOOLTIP_ITEMS}
              align="right"
              variant={variant}
            />
          </div>
          <div className="relative">
            <select
              id={`${idPrefix}-mounting`}
              value={criteria.mounting || 'any'}
              onChange={(e) => {
                const nextId = e.target.value
                if (!MOUNTING_OPTIONS.some((m) => m.id === nextId)) return
                onCriteriaChange({ ...criteria, mounting: nextId })
              }}
              className={selectClasses}
            >
              {MOUNTING_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <ChevronDown className={chevronClasses} aria-hidden="true" />
          </div>
        </div>
      </div>

      <div className={dividerClasses} />

      {/* Row 2: Direct Numeric Criteria (Wattage, Quantity, Budget) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <NumericCriterionInput
          id={`${idPrefix}-wattage`}
          label="Wattage"
          tooltip={
            <FieldTooltip
              label="Wattage"
              description={`Higher watts provide brighter coverage for wider spaces. Valid range: ${wattageBounds.min}W to ${wattageBounds.max.toLocaleString()}W. Leave blank for Any.`}
              variant={variant}
            />
          }
          value={criteria.powerNeeds}
          onChange={(val) =>
            onCriteriaChange({
              ...criteria,
              powerNeeds: val,
              wattageManuallyEdited: true,
            })
          }
          presets={powerPresets}
          suffix="W"
          placeholder="Any"
          allowAny
          maxLength={wattageMaxLength}
          maxCap={wattageBounds.max}
          capMessage={`Maximum wattage is capped at ${wattageBounds.max.toLocaleString()}W, the highest wattage available in our catalog.`}
          variant={variant}
          error={wattageError}
        />

        <NumericCriterionInput
          id={`${idPrefix}-quantity`}
          label="Quantity"
          tooltip={
            <FieldTooltip
              label="Quantity"
              description={`Number of solar lights needed (${QUANTITY_BOUNDS.min} to ${QUANTITY_BOUNDS.max.toLocaleString()} units). Need more than ${QUANTITY_BOUNDS.max.toLocaleString()}? Enter ${QUANTITY_BOUNDS.max.toLocaleString()} and contact the owner to request a larger order.`}
              variant={variant}
            />
          }
          value={criteria.quantity}
          onChange={(val) => onCriteriaChange({ ...criteria, quantity: val })}
          presets={QUANTITY_PRESETS.map((q) => ({ label: q === 50 ? '50+' : `${q}`, value: q }))}
          suffix={safeQuantity === 1 ? 'unit' : 'units'}
          placeholder="1"
          maxLength={quantityMaxLength}
          maxCap={QUANTITY_BOUNDS.max}
          capMessage={`Maximum quantity is capped at ${QUANTITY_BOUNDS.max.toLocaleString()} units. Enter ${QUANTITY_BOUNDS.max.toLocaleString()} and contact the owner for larger orders.`}
          variant={variant}
          error={quantityError}
        />

        <div className="space-y-2">
          <div className="min-h-[22px] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <label htmlFor={`${idPrefix}-budget`} className={labelClasses}>
                Budget
              </label>
              <FieldTooltip
                label="Budget"
                description={
                  budgetMode === 'total'
                    ? `Total project budget across all ${safeQuantity} ${safeQuantity === 1 ? 'unit' : 'units'} (₱${currentBudgetBounds.min.toLocaleString()} to ₱${currentBudgetBounds.max.toLocaleString()}). Leave blank for Any.`
                    : `Target price per solar light (₱${currentBudgetBounds.min.toLocaleString()} to ₱${currentBudgetBounds.max.toLocaleString()}). Switch to Total for bulk budgets, or leave blank for Any.`
                }
                align="right"
                variant={variant}
              />
            </div>
            <div
              className={`inline-flex rounded-lg p-0.5 text-[10px] ${
                isModal
                  ? 'bg-jds-surface-container-high font-bold'
                  : 'bg-neutral-200/70 dark:bg-neutral-800 font-semibold'
              }`}
            >
              <button
                type="button"
                onClick={() => handleBudgetModeSwitch('unit')}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                  budgetMode === 'unit'
                    ? isModal
                      ? 'bg-white text-jds-on-surface shadow-2xs'
                      : 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-2xs'
                    : isModal
                    ? 'text-jds-on-surface-variant'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                Per unit
              </button>
              <button
                type="button"
                onClick={() => handleBudgetModeSwitch('total')}
                className={`px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                  budgetMode === 'total'
                    ? isModal
                      ? 'bg-white text-jds-on-surface shadow-2xs'
                      : 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-white shadow-2xs'
                    : isModal
                    ? 'text-jds-on-surface-variant'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                Total
              </button>
            </div>
          </div>
          <NumericCriterionInput
            id={`${idPrefix}-budget`}
            value={criteria.budget}
            onChange={(val) => onCriteriaChange({ ...criteria, budget: val })}
            presets={budgetPresets}
            prefix="₱"
            placeholder="Any"
            allowAny
            formatWithCommas
            maxLength={8}
            variant={variant}
            error={budgetError}
          />
        </div>
      </div>
    </div>
  )
}

// Direct numeric input control with quick-tap preset pills (ADR-0009)
// Preserves invalid raw entries so strict validators surface clear inline errors instead of silently mutating input.
import { parseStrictWholeNumber } from './matcherConfig'

export default function NumericCriterionInput({
  id,
  label,
  tooltip = null,
  value,
  onChange,
  presets = [],
  prefix = '',
  suffix = '',
  placeholder = '',
  allowAny = false,
  variant = 'matcher', // 'matcher' (neutral/amber) | 'modal' (jds tokens)
  error = '',
  maxLength = 12,
}) {
  const isAny = value === 'any' || value === '' || value === null || value === undefined
  const displayValue = isAny ? '' : String(value)

  const handleInputChange = (e) => {
    const raw = e.target.value.slice(0, maxLength)
    if (raw.trim() === '') {
      onChange(allowAny ? 'any' : '')
      return
    }
    const parsed = parseStrictWholeNumber(raw)
    if (parsed.valid) {
      onChange(parsed.value)
      return
    }
    // Preserve raw invalid string so strict validation renders an inline error
    onChange(raw)
  }

  const isModal = variant === 'modal'

  return (
    <div className="space-y-2">
      {label && (
        <div className="min-h-[22px] flex items-center gap-1.5">
          <label
            htmlFor={id}
            className={
              isModal
                ? 'block text-label-md font-bold text-jds-on-surface'
                : 'block text-xs font-semibold text-neutral-900 dark:text-white'
            }
          >
            {label}
          </label>
          {tooltip}
        </div>
      )}

      {/* Direct Numeric Text Field */}
      <div className="relative flex items-center">
        {prefix && (
          <span
            className={`absolute left-3.5 text-sm font-semibold select-none pointer-events-none ${
              isModal ? 'text-jds-on-surface-variant' : 'text-neutral-400 dark:text-neutral-500'
            }`}
          >
            {prefix}
          </span>
        )}
        <input
          id={id}
          type="text"
          inputMode="numeric"
          maxLength={maxLength}
          value={displayValue}
          onChange={handleInputChange}
          placeholder={isAny && allowAny ? 'Any' : placeholder}
          aria-label={label || undefined}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full h-10 text-sm rounded-xl tabular-nums font-semibold outline-none transition-all ${
            prefix ? 'pl-8' : 'pl-3.5'
          } ${suffix ? 'pr-14' : 'pr-3.5'} ${
            error
              ? isModal
                ? 'bg-white border border-red-500 text-jds-on-surface focus:border-red-500 focus:ring-2 focus:ring-red-500/20'
                : 'bg-white dark:bg-neutral-900 border border-red-500 dark:border-red-500 text-neutral-900 dark:text-white focus:border-red-500 focus:ring-2 focus:ring-red-500/20'
              : isModal
              ? 'bg-white border border-jds-outline-variant/60 text-jds-on-surface focus:border-jds-primary focus:ring-2 focus:ring-jds-primary/20'
              : 'bg-white dark:bg-neutral-900 border border-neutral-200/90 dark:border-neutral-700 text-neutral-900 dark:text-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20'
          }`}
        />
        {suffix && (
          <span
            className={`absolute right-3.5 text-xs font-semibold select-none pointer-events-none ${
              isModal ? 'text-jds-on-surface-variant' : 'text-neutral-400 dark:text-neutral-500'
            }`}
          >
            {suffix}
          </span>
        )}
      </div>

      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs font-medium text-red-600 dark:text-red-400 leading-snug"
        >
          {error}
        </p>
      )}

      {/* Quick-Tap Preset Pills */}
      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => {
            const presetVal = typeof preset === 'object' ? preset.value : preset
            const presetLabel =
              typeof preset === 'object'
                ? preset.label
                : `${preset}${suffix ? suffix.trim() : ''}`
            const isSelected =
              presetVal === 'any'
                ? isAny
                : !isAny && typeof value === 'number' && value === Number(presetVal)

            return (
              <button
                key={String(presetVal)}
                type="button"
                onClick={() => onChange(presetVal)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer tabular-nums ${
                  isSelected
                    ? isModal
                      ? 'bg-jds-primary text-white border-jds-primary'
                      : 'bg-neutral-900 text-white border-neutral-900 dark:bg-white dark:text-neutral-900 dark:border-white'
                    : isModal
                    ? 'bg-white border-jds-outline-variant/40 text-jds-on-surface-variant hover:border-jds-primary'
                    : 'bg-white dark:bg-neutral-800/70 border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-300 hover:border-amber-500/70 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {presetLabel}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

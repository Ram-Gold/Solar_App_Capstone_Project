// Direct numeric input control with quick-tap preset pills (ADR-0009)
// Normalizes user input to digits only while keeping out-of-range numbers visible for inline validation.
import { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { parseStrictWholeNumber } from './matcherConfig'

function countDigitsBefore(str, pos) {
  let count = 0
  for (let i = 0; i < Math.min(pos, str.length); i += 1) {
    if (str[i] >= '0' && str[i] <= '9') count += 1
  }
  return count
}

function caretPosForDigitIndex(formattedStr, digitIndex) {
  if (digitIndex <= 0) return 0
  let seen = 0
  for (let i = 0; i < formattedStr.length; i += 1) {
    if (formattedStr[i] >= '0' && formattedStr[i] <= '9') {
      seen += 1
      if (seen === digitIndex) return i + 1
    }
  }
  return formattedStr.length
}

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
  formatWithCommas = false,
  maxCap = null,
  capMessage = '',
}) {
  const inputRef = useRef(null)
  const pendingCaretDigitsRef = useRef(null)
  const [wasCapped, setWasCapped] = useState(false)

  useEffect(() => {
    if (wasCapped && (typeof maxCap !== 'number' || value !== maxCap)) {
      setWasCapped(false)
    }
  }, [wasCapped, maxCap, value])

  const isAny = value === 'any' || value === '' || value === null || value === undefined
  const displayValue = (() => {
    if (isAny) return ''
    if (formatWithCommas) {
      if (typeof value === 'number' && Number.isFinite(value)) {
        return value.toLocaleString('en-US')
      }
      const parsed = parseStrictWholeNumber(value)
      if (parsed.valid) {
        return parsed.value.toLocaleString('en-US')
      }
    }
    return String(value)
  })()

  const inputMaxLength = formatWithCommas
    ? maxLength + Math.floor((maxLength - 1) / 3)
    : maxLength

  useLayoutEffect(() => {
    if (
      !formatWithCommas ||
      pendingCaretDigitsRef.current === null ||
      !inputRef.current ||
      document.activeElement !== inputRef.current
    ) {
      return
    }
    if (typeof inputRef.current.setSelectionRange === 'function') {
      const nextPos = caretPosForDigitIndex(displayValue, pendingCaretDigitsRef.current)
      inputRef.current.setSelectionRange(nextPos, nextPos)
    }
    pendingCaretDigitsRef.current = null
  }, [displayValue, formatWithCommas])

  const commitDigits = (digits, caretDigitIndex = null) => {
    if (digits === '') {
      setWasCapped(false)
      pendingCaretDigitsRef.current = null
      const nextEmpty = allowAny ? 'any' : ''
      if (nextEmpty !== value) onChange(nextEmpty)
      return
    }
    const parsed = parseStrictWholeNumber(digits)
    if (!parsed.valid) return

    if (typeof maxCap === 'number' && parsed.value > maxCap) {
      setWasCapped(true)
      if (maxCap !== value) {
        if (formatWithCommas) {
          pendingCaretDigitsRef.current = String(maxCap).length
        }
        onChange(maxCap)
      }
      return
    }

    setWasCapped(false)
    if (parsed.value !== value) {
      if (formatWithCommas && caretDigitIndex !== null) {
        const leadingZeros = digits.match(/^0+(?=\d)/)?.[0].length || 0
        pendingCaretDigitsRef.current = Math.max(
          0,
          caretDigitIndex - Math.min(caretDigitIndex, leadingZeros)
        )
      }
      onChange(parsed.value)
    }
  }

  const handleInputChange = (e) => {
    const raw = e.target.value
    const selectionStart = e.target.selectionStart
    const digitsOnly = raw.replace(/\D/g, '').slice(0, maxLength)
    const digitsBefore =
      formatWithCommas && selectionStart !== null
        ? Math.min(countDigitsBefore(raw, selectionStart), maxLength)
        : null
    commitDigits(digitsOnly, digitsBefore)
  }

  const handleKeyDown = (e) => {
    if (!formatWithCommas) return
    const { selectionStart, selectionEnd } = e.target
    if (selectionStart === null || selectionStart !== selectionEnd) return
    const pos = selectionStart

    if (e.key === 'Backspace' && pos > 0 && displayValue[pos - 1] === ',') {
      e.preventDefault()
      const digits = displayValue.replace(/\D/g, '')
      const digitIndexToDelete = countDigitsBefore(displayValue, pos) - 1
      if (digitIndexToDelete < 0 || digitIndexToDelete >= digits.length) return
      const nextDigits = digits.slice(0, digitIndexToDelete) + digits.slice(digitIndexToDelete + 1)
      commitDigits(nextDigits, digitIndexToDelete)
    } else if (e.key === 'Delete' && pos < displayValue.length && displayValue[pos] === ',') {
      e.preventDefault()
      const digits = displayValue.replace(/\D/g, '')
      const digitIndexToDelete = countDigitsBefore(displayValue, pos)
      if (digitIndexToDelete < 0 || digitIndexToDelete >= digits.length) return
      const nextDigits = digits.slice(0, digitIndexToDelete) + digits.slice(digitIndexToDelete + 1)
      commitDigits(nextDigits, digitIndexToDelete)
    }
  }

  const isModal = variant === 'modal'
  const showCapNotice = Boolean(
    wasCapped && capMessage && !error && typeof maxCap === 'number' && value === maxCap
  )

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
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          pattern={formatWithCommas ? '[0-9,]*' : '[0-9]*'}
          maxLength={inputMaxLength}
          value={displayValue}
          onChange={handleInputChange}
          onKeyDown={formatWithCommas ? handleKeyDown : undefined}
          placeholder={isAny && allowAny ? 'Any' : placeholder}
          aria-label={label || undefined}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={
            error ? `${id}-error` : showCapNotice ? `${id}-cap-notice` : undefined
          }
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

      {showCapNotice && (
        <p
          id={`${id}-cap-notice`}
          role="status"
          aria-live="polite"
          className={
            isModal
              ? 'text-xs font-medium text-jds-primary leading-snug'
              : 'text-xs font-medium text-amber-700 dark:text-amber-400 leading-snug'
          }
        >
          {capMessage}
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
                onClick={() => {
                  setWasCapped(false)
                  onChange(presetVal)
                }}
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

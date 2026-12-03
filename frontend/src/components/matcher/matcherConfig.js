// Plain-language options and price helpers for the Product Matcher.
// No technical jargon, no em dashes, no emojis.

export const LOCATIONS = [
  {
    id: 'road',
    label: 'Main road or highway',
    shortLabel: 'Main road',
    desc: 'Tall poles along wide roads and highways (6m to 9m high).',
    basis: 'Tall poles, wide road coverage',
    recommendedWatt: 500,
    bracket: 'Pole mount',
  },
  {
    id: 'street',
    label: 'Street or subdivision',
    shortLabel: 'Street',
    desc: 'Neighborhood streets, barangay roads, and alleys (4m to 6m high).',
    basis: 'Medium poles, street coverage',
    recommendedWatt: 300,
    bracket: 'Pole mount',
  },
  {
    id: 'home',
    label: 'Home, gate, or yard',
    shortLabel: 'Home / yard',
    desc: 'Gates, fences, driveways, and pathways (3m to 4m high).',
    basis: 'Low height, close-range light',
    recommendedWatt: 150,
    bracket: 'Wall or gate',
  },
  {
    id: 'commercial',
    label: 'Parking lot or open yard',
    shortLabel: 'Open yard',
    desc: 'Wide areas like parking lots, courts, and compounds.',
    basis: 'Wide area coverage',
    recommendedWatt: 400,
    bracket: 'Pole or wall',
  },
]

export const FORM_FACTORS = [
  {
    id: 'any',
    label: 'Show both',
    shortLabel: 'Either',
    sunPrompt: 'Not sure yet',
    desc: 'Compare both one-piece and separate-panel lights.',
  },
  {
    id: 'integrated',
    label: 'All-in-One',
    shortLabel: 'All-in-One',
    sunPrompt: 'Full sun directly above the light',
    desc: 'Panel and light are in one piece. Easy to install with no extra wires.',
  },
  {
    id: 'split',
    label: 'Split-Type',
    shortLabel: 'Split-Type',
    sunPrompt: 'Under a roof, trees, or shade',
    desc: 'Solar panel sits outside in the sun with a cable to the light.',
  },
]

export const MOUNTING_OPTIONS = [
  {
    id: 'any',
    label: 'Either',
    shortLabel: 'Either',
    desc: 'Show lights for poles, walls, and gates.',
  },
  {
    id: 'pole',
    label: 'On a pole',
    shortLabel: 'With pole',
    desc: 'For street poles, posts, or new pole setups.',
  },
  {
    id: 'wall',
    label: 'On a wall or gate',
    shortLabel: 'Wall / gate',
    desc: 'No pole needed. Mounts on a wall, fence, roof edge, or gate.',
  },
]

export const POWER_PRESETS = [100, 150, 200, 300, 400, 500, 600, 800, 1000]
export const QUANTITY_PRESETS = [1, 5, 10, 20, 50]

export const INITIAL_MATCHER_CRITERIA = {
  location: 'street',
  formFactor: 'any',
  mounting: 'any',
  powerNeeds: 300,
  wattageManuallyEdited: false,
  quantity: 1,
  budget: '',
  budgetMode: 'unit',
  threshold: 0.70,
}

export const BUDGET_PRESETS = [
  { label: '₱1,500', value: 1500 },
  { label: '₱2,500', value: 2500 },
  { label: '₱3,500', value: 3500 },
  { label: '₱5,000', value: 5000 },
  { label: 'Any', value: 'any' },
]

export function formatPeso(amount) {
  const num = Number(amount)
  if (isNaN(num) || num <= 0) return 'Ask for price'
  return `₱${Math.round(num).toLocaleString()}`
}

export function formatPriceRange(raw) {
  if (!raw) return 'Ask for price'
  const str = String(raw).trim()
  const cleaned = str.replace(/₱/g, '').trim()
  if (cleaned.includes('-')) {
    const parts = cleaned.split('-').map((s) => s.trim())
    const min = Number(parts[0]?.replace(/[^0-9]/g, ''))
    const max = Number(parts[1]?.replace(/[^0-9]/g, ''))
    if (!isNaN(min) && !isNaN(max) && min > 0 && max > 0) {
      return `₱${min.toLocaleString()} to ₱${max.toLocaleString()}`
    }
    return `₱${parts[0]} to ₱${parts[1]}`
  }
  if (cleaned.endsWith('+')) {
    const num = Number(cleaned.replace(/[^0-9]/g, ''))
    if (!isNaN(num) && num > 0) {
      return `From ₱${num.toLocaleString()}`
    }
  }
  const singleNum = Number(cleaned.replace(/[^0-9]/g, ''))
  if (!isNaN(singleNum) && singleNum > 0) {
    return `₱${singleNum.toLocaleString()}`
  }
  return `₱${cleaned}`
}

export function formatEstimatedTotal(totalPriceInfo) {
  if (!totalPriceInfo || !totalPriceInfo.hasPrice || !totalPriceInfo.min) {
    return 'Ask for quote'
  }
  if (totalPriceInfo.max && totalPriceInfo.max !== totalPriceInfo.min) {
    return `₱${totalPriceInfo.min.toLocaleString()} to ₱${totalPriceInfo.max.toLocaleString()}`
  }
  return `₱${totalPriceInfo.min.toLocaleString()}`
}

export const WATTAGE_BOUNDS = { min: 25, max: 1000 }
export const QUANTITY_BOUNDS = { min: 1, max: 500 }
export const BUDGET_UNIT_BOUNDS = { min: 500, max: 50000 }
export const BUDGET_TOTAL_BOUNDS = { min: 500, max: 5000000 }
export const BUDGET_BOUNDS = BUDGET_UNIT_BOUNDS

export function getBudgetBounds(budgetMode = 'unit') {
  return budgetMode === 'total' ? BUDGET_TOTAL_BOUNDS : BUDGET_UNIT_BOUNDS
}

export function getWattageBounds(catalogBounds) {
  const dbMax = Number(catalogBounds?.maxCatalogWatt ?? catalogBounds?.maxWatt)
  const max =
    Number.isInteger(dbMax) && dbMax >= WATTAGE_BOUNDS.min
      ? dbMax
      : WATTAGE_BOUNDS.max
  return { min: WATTAGE_BOUNDS.min, max }
}

const VALID_LOCATION_IDS = new Set(LOCATIONS.map((l) => l.id))
const VALID_FORM_FACTOR_IDS = new Set(FORM_FACTORS.map((f) => f.id))
const VALID_MOUNTING_IDS = new Set(MOUNTING_OPTIONS.map((m) => m.id))
const VALID_BUDGET_MODES = new Set(['unit', 'total'])

export function parseStrictWholeNumber(value) {
  if (typeof value === 'number') {
    if (Number.isInteger(value) && Number.isSafeInteger(value) && value >= 0) {
      return { valid: true, value }
    }
    return { valid: false }
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!/^\d+$/.test(trimmed)) return { valid: false }
    const parsed = Number(trimmed)
    if (!Number.isSafeInteger(parsed)) return { valid: false }
    return { valid: true, value: parsed }
  }
  return { valid: false }
}

function validateBoundedWholeNumber(value, { bounds, allowEmpty, noun, rangeLabel, emptyError }) {
  const isEmpty = value === '' || value === null || value === undefined || (allowEmpty && value === 'any')
  if (isEmpty) return allowEmpty ? '' : emptyError

  const suffix = allowEmpty ? ', or leave blank for Any.' : '.'
  const parsed = parseStrictWholeNumber(value)
  if (!parsed.valid) {
    return `Enter a whole number between ${rangeLabel}${suffix}`
  }
  if (parsed.value < bounds.min || parsed.value > bounds.max) {
    return `Enter ${noun} between ${rangeLabel}${suffix}`
  }
  return ''
}

export function getBudgetValidationError(value, budgetMode = 'unit') {
  const bounds = getBudgetBounds(budgetMode)
  return validateBoundedWholeNumber(value, {
    bounds,
    allowEmpty: true,
    noun: 'an amount',
    rangeLabel: `₱${bounds.min.toLocaleString()} and ₱${bounds.max.toLocaleString()}`,
  })
}

export function getWattageValidationError(value, catalogBounds) {
  const bounds = getWattageBounds(catalogBounds)
  return validateBoundedWholeNumber(value, {
    bounds,
    allowEmpty: true,
    noun: 'a wattage',
    rangeLabel: `${bounds.min}W and ${bounds.max.toLocaleString()}W`,
  })
}

export function getQuantityValidationError(value) {
  const rangeLabel = `${QUANTITY_BOUNDS.min} and ${QUANTITY_BOUNDS.max.toLocaleString()} units`
  return validateBoundedWholeNumber(value, {
    bounds: QUANTITY_BOUNDS,
    allowEmpty: false,
    noun: 'a quantity',
    rangeLabel,
    emptyError: `Enter a quantity between ${rangeLabel}.`,
  })
}

export function getDropdownValidationErrors(criteria = {}) {
  const locationError = VALID_LOCATION_IDS.has(criteria.location)
    ? ''
    : 'Select a valid location option.'
  const formFactorError = VALID_FORM_FACTOR_IDS.has(criteria.formFactor || 'any')
    ? ''
    : 'Select a valid light style option.'
  const mountingError = VALID_MOUNTING_IDS.has(criteria.mounting || 'any')
    ? ''
    : 'Select a valid mounting option.'
  const budgetModeError = VALID_BUDGET_MODES.has(criteria.budgetMode || 'unit')
    ? ''
    : 'Select a valid budget mode.'
  return {
    locationError,
    formFactorError,
    mountingError,
    budgetModeError,
    hasDropdownError: Boolean(locationError || formFactorError || mountingError || budgetModeError),
  }
}

export function validateMatcherCriteria(criteria = {}, catalogBounds) {
  const budgetMode = VALID_BUDGET_MODES.has(criteria.budgetMode) ? criteria.budgetMode : 'unit'
  const wattageError = getWattageValidationError(criteria.powerNeeds, catalogBounds)
  const quantityError = getQuantityValidationError(criteria.quantity)
  const budgetError = getBudgetValidationError(criteria.budget, budgetMode)
  const dropdownErrors = getDropdownValidationErrors(criteria)
  return {
    wattageError,
    quantityError,
    budgetError,
    dropdownErrors,
    hasError: Boolean(wattageError || quantityError || budgetError || dropdownErrors.hasDropdownError),
  }
}

export function sanitizeMatcherCriteria(criteria = {}, catalogBounds) {
  const location = VALID_LOCATION_IDS.has(criteria.location) ? criteria.location : 'street'
  const formFactor = VALID_FORM_FACTOR_IDS.has(criteria.formFactor) ? criteria.formFactor : 'any'
  const mounting = VALID_MOUNTING_IDS.has(criteria.mounting) ? criteria.mounting : 'any'
  const budgetMode = VALID_BUDGET_MODES.has(criteria.budgetMode) ? criteria.budgetMode : 'unit'
  const budgetBounds = getBudgetBounds(budgetMode)
  const wattageBounds = getWattageBounds(catalogBounds)

  const parsedPower = parseStrictWholeNumber(criteria.powerNeeds)
  const powerNeeds =
    parsedPower.valid &&
    parsedPower.value >= wattageBounds.min &&
    parsedPower.value <= wattageBounds.max
      ? parsedPower.value
      : 'any'

  const parsedQty = parseStrictWholeNumber(criteria.quantity)
  const quantity =
    parsedQty.valid &&
    parsedQty.value >= QUANTITY_BOUNDS.min &&
    parsedQty.value <= QUANTITY_BOUNDS.max
      ? parsedQty.value
      : 1

  const parsedBudget = parseStrictWholeNumber(criteria.budget)
  const budget =
    parsedBudget.valid &&
    parsedBudget.value >= budgetBounds.min &&
    parsedBudget.value <= budgetBounds.max
      ? parsedBudget.value
      : 'any'

  const rawThreshold = Number(criteria.threshold)
  const threshold =
    Number.isFinite(rawThreshold) && rawThreshold > 0 && rawThreshold <= 1
      ? rawThreshold
      : INITIAL_MATCHER_CRITERIA.threshold

  return {
    location,
    formFactor,
    mounting,
    powerNeeds,
    wattageManuallyEdited: Boolean(criteria.wattageManuallyEdited),
    quantity,
    budget,
    budgetMode,
    threshold,
  }
}

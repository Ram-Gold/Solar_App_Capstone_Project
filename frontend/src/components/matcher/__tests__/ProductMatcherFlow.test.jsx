import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { useState, useMemo } from 'react'
import DirectSpecForm from '../DirectSpecForm'
import MultiCriteriaMatchModal from '../../MultiCriteriaMatchModal'
import {
  INITIAL_MATCHER_CRITERIA,
  sanitizeMatcherCriteria,
  validateMatcherCriteria,
  getDropdownValidationErrors,
} from '../matcherConfig'
import { matchSolarProducts, getCatalogBounds } from '../../../lib/multiCriteriaMatcher'

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }) => children,
  motion: {
    div: ({ children, className, style, role }) => (
      <div className={className} style={style} role={role}>
        {children}
      </div>
    ),
  },
}))

afterEach(() => {
  cleanup()
})

const TEST_PRODUCTS = [
  {
    id: 1,
    name: 'Integrated Solar Street Light 200W',
    type: 'Integrated Solar Street Light',
    watt: 200,
    min_price: 1500,
    max_price: 2500,
    price_range: '1500-2500',
    waterproof_grade: 'IP67',
    solar_panel: 'Monocrystalline',
    in_stock: true,
    stock_quantity: 12,
  },
  {
    id: 2,
    name: 'Aviation Aluminum Solar Road Light 500W',
    type: 'Aviation Aluminum Solar Road Light',
    watt: 500,
    min_price: 3000,
    max_price: 4500,
    price_range: '3000-4500',
    waterproof_grade: 'IP65',
    solar_panel: 'Monocrystalline',
    in_stock: true,
    stock_quantity: 8,
  },
  {
    id: 3,
    name: 'KKSKY Solar Floodlight 400W',
    type: 'KKSKY Solar Floodlight',
    watt: 400,
    min_price: null,
    max_price: null,
    price_range: null,
    waterproof_grade: 'IP67',
    solar_panel: '6V 40W',
    in_stock: true,
    stock_quantity: 20,
  },
]

function MatcherHarness({ initialCriteria, onConsult = vi.fn() }) {
  const [criteria, setCriteria] = useState({
    ...INITIAL_MATCHER_CRITERIA,
    ...initialCriteria,
  })
  const bounds = useMemo(() => getCatalogBounds(TEST_PRODUCTS), [])
  const sanitized = useMemo(() => sanitizeMatcherCriteria(criteria), [criteria])
  const matchResult = useMemo(
    () =>
      matchSolarProducts(
        TEST_PRODUCTS,
        {
          location: sanitized.location,
          formFactor: sanitized.formFactor,
          mounting: sanitized.mounting,
          powerNeeds: sanitized.powerNeeds,
          quantity: sanitized.quantity,
          budget: sanitized.budget,
          budgetMode: sanitized.budgetMode,
        },
        {
          threshold: 0.70,
          limit: 4,
          unlistedLimit: 4,
          separateUnlisted: true,
          catalogBounds: bounds,
        }
      ),
    [sanitized, bounds]
  )

  return (
    <MemoryRouter>
      <DirectSpecForm
        criteria={criteria}
        onCriteriaChange={setCriteria}
        matchResult={matchResult}
        catalogBounds={bounds}
        onConsultAssistant={onConsult}
        onRestart={() => setCriteria(INITIAL_MATCHER_CRITERIA)}
      />
    </MemoryRouter>
  )
}

describe('Direct-Entry Product Matcher with Dropdowns, Tooltips & Strict Validation (ADR-0009)', () => {
  it('renders 3 dropdowns, 6 field tooltips, preset pills, no guided flow, and supports Submit, Edit answers, and Start over', () => {
    const { container } = render(<MatcherHarness />)

    // Deprecated entry screen and guided controls must not exist
    expect(screen.queryByText('Help me choose')).toBeNull()
    expect(screen.queryByText('I know what I need')).toBeNull()
    expect(screen.queryByText('Step-by-step')).toBeNull()
    expect(screen.getByText('Tell us what you need')).toBeTruthy()

    // Dropdowns instead of radio groups or sliders
    expect(screen.queryAllByRole('radiogroup').length).toBe(0)
    expect(container.querySelectorAll('input[type="range"]').length).toBe(0)
    expect(screen.getByLabelText('Location').tagName).toBe('SELECT')
    expect(screen.getByLabelText('Light Style').tagName).toBe('SELECT')
    expect(screen.getByLabelText('Mounting').tagName).toBe('SELECT')

    // Zero inline per-field description paragraphs (only the form header subtitle <p> exists)
    expect(container.querySelectorAll('form p').length).toBe(1)

    // All 6 field help tooltips open the dark minimal portaled tooltip and dismiss cleanly
    for (const fieldName of ['Location', 'Light Style', 'Mounting', 'Wattage', 'Quantity', 'Budget']) {
      const trigger = screen.getByRole('button', { name: `About ${fieldName}` })
      fireEvent.click(trigger)
      const tip = screen.getByRole('tooltip')
      expect(tip.parentElement).toBe(document.body)
      expect(tip.className).toContain('fixed')
      expect(tip.className).toContain('bg-neutral-800')
      if (fieldName === 'Light Style') {
        expect(within(tip).getByText(/Full sun directly above the light/i)).toBeTruthy()
        expect(within(tip).getByText(/Under a roof, trees, or shade/i)).toBeTruthy()
      }
      // Blur dismisses keyboard-pinned tooltip as well
      fireEvent.blur(trigger)
      expect(screen.queryByRole('tooltip')).toBeNull()
    }

    // Escape also dismisses an open tooltip
    fireEvent.click(screen.getByRole('button', { name: 'About Location' }))
    expect(screen.getByRole('tooltip')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()

    // Initial numeric defaults: 300W, 1 unit, blank (Any) budget; preset pills kept
    const wattInput = screen.getByLabelText('Wattage')
    const qtyInput = screen.getByLabelText('Quantity')
    const budgetInput = screen.getByLabelText('Budget')
    expect(wattInput.getAttribute('inputmode')).toBe('numeric')
    expect(qtyInput.getAttribute('inputmode')).toBe('numeric')
    expect(budgetInput.getAttribute('inputmode')).toBe('numeric')
    expect(wattInput.value).toBe('300')
    expect(qtyInput.value).toBe('1')
    expect(budgetInput.value).toBe('')
    expect(screen.getByRole('button', { name: '50+' })).toBeTruthy()

    // Results stay hidden until Submit
    expect(screen.queryByText('Your best matches')).toBeNull()

    // Enter budget and submit
    fireEvent.change(budgetInput, { target: { value: '3500' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))

    // Results render with on-demand Match Breakdown popover
    expect(screen.getByText('Your best matches')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Match breakdown' })).toBeNull()
    expect(screen.getByText(/Price upon inquiry \(1\)/i)).toBeTruthy()
    expect(screen.getByText('KKSKY Solar Floodlight 400W')).toBeTruthy()

    const matchTriggers = screen.getAllByRole('button', { name: /Match breakdown for .*match/i })
    fireEvent.click(matchTriggers[0])
    const dialog = screen.getByRole('dialog', { name: 'Match breakdown' })
    expect(within(dialog).getByText('Location')).toBeTruthy()
    expect(within(dialog).getByText('Budget')).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Match breakdown' })).toBeNull()

    // Edit answers preserves inputs
    fireEvent.click(screen.getByText('Edit answers'))
    expect(screen.getByLabelText('Budget').value).toBe('3500')
    expect(screen.getByLabelText('Wattage').value).toBe('300')

    // Re-submit and Start over resets inputs to defaults and returns to form
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    fireEvent.click(screen.getByRole('button', { name: /Start over/i }))
    expect(screen.getByText('Tell us what you need')).toBeTruthy()
    expect(screen.getByLabelText('Budget').value).toBe('')
    expect(screen.getByLabelText('Wattage').value).toBe('300')
  })

  it('auto-updates wattage when switching Location dropdown until manually edited, and resets in place via Reset fields', () => {
    render(<MatcherHarness />)

    const locationSelect = screen.getByLabelText('Location')
    const wattInput = screen.getByLabelText('Wattage')

    fireEvent.change(locationSelect, { target: { value: 'home' } })
    expect(wattInput.value).toBe('150')

    fireEvent.change(wattInput, { target: { value: '450' } })
    expect(wattInput.value).toBe('450')
    fireEvent.change(locationSelect, { target: { value: 'road' } })
    expect(wattInput.value).toBe('450')

    fireEvent.click(screen.getByRole('button', { name: /Reset fields/i }))
    expect(screen.getByLabelText('Wattage').value).toBe('300')
    expect(screen.getByLabelText('Location').value).toBe('street')
  })

  it('strictly validates negative, non-numeric, zero, and out-of-range inputs and blocks Submit', () => {
    render(<MatcherHarness />)

    const wattInput = screen.getByLabelText('Wattage')
    const qtyInput = screen.getByLabelText('Quantity')
    const budgetInput = screen.getByLabelText('Budget')

    // Negative budget is preserved & rejected (not silently turned into 500)
    fireEvent.change(budgetInput, { target: { value: '-500' } })
    expect(budgetInput.value).toBe('-500')
    expect(screen.getByText(/Enter a whole number between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    // Zero, below-min (100), & above-max (100000) per-unit budget rejected, and toggling budget mode must not clamp out-of-range value
    fireEvent.change(budgetInput, { target: { value: '0' } })
    expect(screen.getByText(/Enter an amount between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.change(budgetInput, { target: { value: '100' } })
    expect(screen.getByText(/Enter an amount between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.change(budgetInput, { target: { value: '100000' } })
    expect(screen.getByText(/Enter an amount between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Total' }))
    expect(budgetInput.value).toBe('100000')
    // 100,000 is valid in Total mode (₱500–₱5,000,000), while 6,000,000 exceeds Total max
    expect(screen.queryByText(/Enter an amount between/i)).toBeNull()
    fireEvent.change(budgetInput, { target: { value: '6000000' } })
    expect(screen.getByText(/Enter an amount between ₱500 and ₱5,000,000/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Per unit' }))
    expect(budgetInput.value).toBe('6000000')
    fireEvent.change(budgetInput, { target: { value: '' } })

    // Below-min (10W), above-max (1500W), and decimal/non-numeric wattage rejected
    fireEvent.change(wattInput, { target: { value: '10' } })
    expect(screen.getByText(/Enter a wattage between 25W and 1,000W/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(wattInput, { target: { value: '1500' } })
    expect(screen.getByText(/Enter a wattage between 25W and 1,000W/i)).toBeTruthy()

    fireEvent.change(wattInput, { target: { value: '12.5' } })
    expect(screen.getByText(/Enter a whole number between 25W and 1,000W/i)).toBeTruthy()
    fireEvent.change(wattInput, { target: { value: '300' } })

    // Invalid quantity (empty, 0, > 500, letters) rejected
    fireEvent.change(qtyInput, { target: { value: '' } })
    expect(screen.getByText(/Enter a quantity between 1 and 500 units/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(qtyInput, { target: { value: '0' } })
    expect(screen.getByText(/Enter a quantity between 1 and 500 units/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(qtyInput, { target: { value: '600' } })
    expect(screen.getByText(/Enter a quantity between 1 and 500 units/i)).toBeTruthy()

    fireEvent.change(qtyInput, { target: { value: 'abc' } })
    expect(screen.getByText(/Enter a whole number between 1 and 500 units/i)).toBeTruthy()

    // Fixing quantity unblocks submission
    fireEvent.change(qtyInput, { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.getByText('Your best matches')).toBeTruthy()
  })

  it('validates and sanitizes untrusted or malformed criteria safely via allowlists', () => {
    const tampered = {
      location: '<script>alert(1)</script>',
      formFactor: 'invalid_style',
      mounting: 'roof_drop',
      powerNeeds: '-999',
      quantity: '0',
      budget: 'abc',
      budgetMode: 'hacker',
      threshold: 99,
    }
    const dropdownErrors = getDropdownValidationErrors(tampered)
    expect(dropdownErrors.hasDropdownError).toBe(true)
    expect(dropdownErrors.locationError).toBeTruthy()
    expect(dropdownErrors.formFactorError).toBeTruthy()
    expect(dropdownErrors.mountingError).toBeTruthy()
    expect(dropdownErrors.budgetModeError).toBeTruthy()
    expect(validateMatcherCriteria(tampered).hasError).toBe(true)

    const clean = sanitizeMatcherCriteria(tampered)
    expect(clean).toEqual({
      location: 'street',
      formFactor: 'any',
      mounting: 'any',
      powerNeeds: 'any',
      wattageManuallyEdited: false,
      quantity: 1,
      budget: 'any',
      budgetMode: 'unit',
      threshold: 0.70,
    })
  })

  it('shows below-budget alert after Submit when valid positive budget is below lowest-priced solar light', () => {
    render(<MatcherHarness initialCriteria={{ budget: 500 }} />)
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))

    expect(screen.getByRole('alert').textContent).toContain('Budget is below our lowest-priced solar light')
    expect(screen.getByText('Closest price option')).toBeTruthy()
  })

  it('displays "Any" for unset criteria inside Match Breakdown popover and invokes assistant callback', () => {
    const onConsult = vi.fn()
    render(<MatcherHarness onConsult={onConsult} />)

    fireEvent.change(screen.getByLabelText('Wattage'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))

    expect(screen.getByText('Your best matches')).toBeTruthy()
    const matchTriggers = screen.getAllByRole('button', { name: /Match breakdown for .*match/i })
    fireEvent.click(matchTriggers[0])
    const dialog = screen.getByRole('dialog', { name: 'Match breakdown' })
    expect(within(dialog).getAllByText('Any').length).toBeGreaterThanOrEqual(2)

    fireEvent.click(screen.getByText('Ask assistant'))
    expect(onConsult).toHaveBeenCalledTimes(1)
  })

  it('renders shared dropdowns, tooltips, strict validation, and Match Breakdown in MultiCriteriaMatchModal', () => {
    render(
      <MemoryRouter>
        <MultiCriteriaMatchModal isOpen onClose={vi.fn()} products={TEST_PRODUCTS} />
      </MemoryRouter>
    )

    expect(screen.queryAllByRole('radiogroup').length).toBe(0)
    expect(screen.getByLabelText('Location').tagName).toBe('SELECT')
    expect(screen.getByLabelText('Light Style').tagName).toBe('SELECT')
    expect(screen.getByLabelText('Mounting').tagName).toBe('SELECT')
    expect(screen.getByRole('button', { name: 'About Location' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'About Location' }))
    const modalTooltip = screen.getByRole('tooltip')
    expect(modalTooltip.parentElement).toBe(document.body)
    expect(modalTooltip.className).toContain('fixed')
    expect(modalTooltip.className).toContain('bg-neutral-800')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()

    const budgetInput = screen.getByLabelText('Budget')
    expect(budgetInput.value).toBe('')

    fireEvent.change(budgetInput, { target: { value: '-100' } })
    expect(screen.getByText(/Enter a whole number between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(budgetInput, { target: { value: '3500' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.getByText('Your best matches')).toBeTruthy()
    expect(screen.queryByRole('dialog', { name: 'Match breakdown' })).toBeNull()

    const matchTriggers = screen.getAllByRole('button', { name: /Match breakdown for .*match/i })
    fireEvent.click(matchTriggers[0])
    expect(screen.getByRole('dialog', { name: 'Match breakdown' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Start over/i }))
    expect(screen.getByLabelText('Budget').value).toBe('')
  })

  it('opens QuoteModal directly in Consultation Inquiry mode with prefilled quantity and bulk topic when clicking "Inquire this" on /match results', () => {
    render(<MatcherHarness />)

    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.getByText('Your best matches')).toBeTruthy()

    const inquireButtons = screen.getAllByRole('button', { name: /Inquire this/i })
    fireEvent.click(inquireButtons[0])

    // QuoteModal opens in Consultation Inquiry mode with prefilled quantity 20 and bulk topic
    expect(screen.getByText(/Consultation Topic \/ Inquiry Need/i)).toBeTruthy()
    const modalQtyInput = screen.getByLabelText('Quantity')
    expect(modalQtyInput.value).toBe('20')

    const topicSelect = screen.getByDisplayValue('Bulk Procurement / LGU Illumination Project Quote')
    expect(topicSelect.tagName).toBe('SELECT')

    // Editable stepper adjusts quantity and clamps to 500 max
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }))
    expect(modalQtyInput.value).toBe('21')
    fireEvent.change(modalQtyInput, { target: { value: '999' } })
    expect(modalQtyInput.value).toBe('500')
  })

  it('closes MultiCriteriaMatchModal and opens QuoteModal with prefilled quantity when clicking "Inquire this" in /browse quick-match modal', () => {
    const onClose = vi.fn()
    function ModalWrapper() {
      const [open, setOpen] = useState(true)
      return (
        <MemoryRouter>
          <MultiCriteriaMatchModal
            isOpen={open}
            onClose={() => {
              onClose()
              setOpen(false)
            }}
            products={TEST_PRODUCTS}
          />
        </MemoryRouter>
      )
    }

    render(<ModalWrapper />)

    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))

    const inquireButtons = screen.getAllByRole('button', { name: /Inquire this/i })
    fireEvent.click(inquireButtons[0])

    expect(onClose).toHaveBeenCalledTimes(1)
    // Matcher results modal closed while QuoteModal stayed open with quantity 10
    expect(screen.queryByText('Your best matches')).toBeNull()
    expect(screen.getByText(/Consultation Topic \/ Inquiry Need/i)).toBeTruthy()
    expect(screen.getByLabelText('Quantity').value).toBe('10')
    expect(screen.getByDisplayValue('Bulk Procurement / LGU Illumination Project Quote')).toBeTruthy()
  })
})

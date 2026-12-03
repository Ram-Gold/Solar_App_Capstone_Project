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
  {
    id: 4,
    name: 'Solar Floodlight JDL 1000W',
    type: 'Solar Floodlight JDL',
    watt: 1000,
    min_price: 3500,
    max_price: 5000,
    price_range: '3500-5000',
    waterproof_grade: 'IP67',
    solar_panel: '6V 55W',
    in_stock: true,
    stock_quantity: 6,
  },
]

function MatcherHarness({ initialCriteria, onConsult = vi.fn() }) {
  const [criteria, setCriteria] = useState({
    ...INITIAL_MATCHER_CRITERIA,
    ...initialCriteria,
  })
  const bounds = useMemo(() => getCatalogBounds(TEST_PRODUCTS), [])
  const sanitized = useMemo(() => sanitizeMatcherCriteria(criteria, bounds), [criteria, bounds])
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
    expect(wattInput.getAttribute('pattern')).toBe('[0-9]*')
    expect(qtyInput.getAttribute('pattern')).toBe('[0-9]*')
    expect(budgetInput.getAttribute('pattern')).toBe('[0-9,]*')
    expect(wattInput.value).toBe('300')
    expect(qtyInput.value).toBe('1')
    expect(budgetInput.value).toBe('')
    expect(screen.getByRole('button', { name: '50+' })).toBeTruthy()

    // Results stay hidden until Submit
    expect(screen.queryByText('Your best matches')).toBeNull()

    // Enter budget and submit
    fireEvent.change(budgetInput, { target: { value: '3500' } })
    expect(budgetInput.value).toBe('3,500')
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
    expect(screen.getByLabelText('Budget').value).toBe('3,500')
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

  it('normalizes wattage, quantity, and budget user input to digits only while still validating bounds and blocking Submit', () => {
    render(<MatcherHarness />)

    const locationSelect = screen.getByLabelText('Location')
    const wattInput = screen.getByLabelText('Wattage')
    const qtyInput = screen.getByLabelText('Quantity')
    const budgetInput = screen.getByLabelText('Budget')

    // Non-numeric input on Wattage is stripped to digits only without falsely marking wattage as manually edited
    fireEvent.change(wattInput, { target: { value: '300abc' } })
    expect(wattInput.value).toBe('300')
    fireEvent.change(locationSelect, { target: { value: 'home' } })
    expect(wattInput.value).toBe('150')

    fireEvent.change(wattInput, { target: { value: 'abc' } })
    expect(wattInput.value).toBe('')
    fireEvent.change(wattInput, { target: { value: '-400W' } })
    expect(wattInput.value).toBe('400')
    fireEvent.change(wattInput, { target: { value: '12.5' } })
    expect(wattInput.value).toBe('125')

    // Non-numeric input on Budget is normalized to numeric digits and formatted with commas
    fireEvent.change(budgetInput, { target: { value: 'abc' } })
    expect(budgetInput.value).toBe('')
    fireEvent.change(budgetInput, { target: { value: '-' } })
    expect(budgetInput.value).toBe('')
    fireEvent.change(budgetInput, { target: { value: '₱3,500' } })
    expect(budgetInput.value).toBe('3,500')
    fireEvent.change(budgetInput, { target: { value: '-500' } })
    expect(budgetInput.value).toBe('500')
    expect(screen.queryByText(/Enter an amount between/i)).toBeNull()

    // Zero, below-min (100), & above-max (100000) per-unit budget rejected, and toggling budget mode must not clamp out-of-range value
    fireEvent.change(budgetInput, { target: { value: '0' } })
    expect(screen.getByText(/Enter an amount between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(budgetInput, { target: { value: '100' } })
    expect(screen.getByText(/Enter an amount between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.change(budgetInput, { target: { value: '100000' } })
    expect(budgetInput.value).toBe('100,000')
    expect(screen.getByText(/Enter an amount between ₱500 and ₱50,000/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Total' }))
    expect(budgetInput.value).toBe('100,000')
    // 100,000 is valid in Total mode (₱500–₱5,000,000), while 6,000,000 exceeds Total max
    expect(screen.queryByText(/Enter an amount between/i)).toBeNull()
    fireEvent.change(budgetInput, { target: { value: '6000000' } })
    expect(budgetInput.value).toBe('6,000,000')
    expect(screen.getByText(/Enter an amount between ₱500 and ₱5,000,000/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Per unit' }))
    expect(budgetInput.value).toBe('6,000,000')
    fireEvent.change(budgetInput, { target: { value: '' } })

    // Below-min (10W) wattage is rejected; above-max (1500W) is capped at 1000W with explicit notice
    fireEvent.change(wattInput, { target: { value: '10' } })
    expect(screen.getByText(/Enter a wattage between 25W and 1,000W/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(wattInput, { target: { value: '1500' } })
    expect(wattInput.value).toBe('1000')
    expect(
      screen.getByText(/Maximum wattage is capped at 1,000W, the highest wattage available in our catalog\./i)
    ).toBeTruthy()
    fireEvent.change(wattInput, { target: { value: '300' } })
    expect(screen.queryByText(/Maximum wattage is capped at/i)).toBeNull()

    // Quantity normalizes non-digits, rejects empty and 0, and caps > 500 with explicit notice
    fireEvent.change(qtyInput, { target: { value: '20 units' } })
    expect(qtyInput.value).toBe('20')
    fireEvent.change(qtyInput, { target: { value: '05' } })
    expect(qtyInput.value).toBe('5')

    fireEvent.change(qtyInput, { target: { value: 'abc' } })
    expect(qtyInput.value).toBe('')
    expect(screen.getByText(/Enter a quantity between 1 and 500 units/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(qtyInput, { target: { value: '0' } })
    expect(screen.getByText(/Enter a quantity between 1 and 500 units/i)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.queryByText('Your best matches')).toBeNull()

    fireEvent.change(qtyInput, { target: { value: '600' } })
    expect(qtyInput.value).toBe('500')
    expect(
      screen.getByText(/Maximum quantity is capped at 500 units\. Enter 500 and contact the owner for larger orders\./i)
    ).toBeTruthy()

    // Fixing quantity clears cap notice and submits cleanly
    fireEvent.change(qtyInput, { target: { value: '2' } })
    expect(screen.queryByText(/Maximum quantity is capped at/i)).toBeNull()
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

    fireEvent.change(budgetInput, { target: { value: 'abc' } })
    expect(budgetInput.value).toBe('')
    fireEvent.change(budgetInput, { target: { value: '-100' } })
    expect(budgetInput.value).toBe('100')
    expect(screen.getByText(/Enter an amount between ₱500 and ₱50,000/i)).toBeTruthy()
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

  it('formats budget with automated commas without breaking presets, mode switching, or comma Backspace/Delete', () => {
    render(<MatcherHarness />)

    const budgetInput = screen.getByLabelText('Budget')
    const qtyInput = screen.getByLabelText('Quantity')

    // Typing numbers formats automatically with commas
    fireEvent.change(budgetInput, { target: { value: '4000' } })
    expect(budgetInput.value).toBe('4,000')

    fireEvent.change(budgetInput, { target: { value: '50000' } })
    expect(budgetInput.value).toBe('50,000')

    fireEvent.change(budgetInput, { target: { value: '1250000' } })
    expect(budgetInput.value).toBe('1,250,000')

    // Pasting formatted peso string formats cleanly and submits without error
    fireEvent.change(budgetInput, { target: { value: '₱50,000' } })
    expect(budgetInput.value).toBe('50,000')

    // Backspacing immediately after comma in "50,000" (index 3) removes '0' before comma -> "5,000"
    budgetInput.focus()
    budgetInput.setSelectionRange(3, 3)
    fireEvent.keyDown(budgetInput, { key: 'Backspace' })
    expect(budgetInput.value).toBe('5,000')

    // Deleting immediately before comma in "5,000" (index 1) removes '0' after comma -> "500"
    budgetInput.setSelectionRange(1, 1)
    fireEvent.keyDown(budgetInput, { key: 'Delete' })
    expect(budgetInput.value).toBe('500')

    // Clicking a preset pill populates comma-formatted value and switching Per unit <-> Total converts cleanly
    fireEvent.click(screen.getByRole('button', { name: '₱3,500' }))
    expect(budgetInput.value).toBe('3,500')
    fireEvent.change(qtyInput, { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Total' }))
    expect(budgetInput.value).toBe('35,000')

    // Clearing budget resets back to empty ("Any" placeholder)
    fireEvent.change(budgetInput, { target: { value: '' } })
    expect(budgetInput.value).toBe('')
    expect(budgetInput.getAttribute('placeholder')).toBe('Any')

    // Valid formatted budget submits cleanly
    fireEvent.change(budgetInput, { target: { value: '50000' } })
    expect(budgetInput.value).toBe('50,000')
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.getByText('Your best matches')).toBeTruthy()
  })

  it('caps wattage at catalog database maximum (1,000W) and quantity at 500 with explicit notices and clean reset', () => {
    render(<MatcherHarness />)

    const wattInput = screen.getByLabelText('Wattage')
    const qtyInput = screen.getByLabelText('Quantity')
    expect(Number(wattInput.getAttribute('maxlength'))).toBe(5)
    expect(Number(qtyInput.getAttribute('maxlength'))).toBe(4)

    // Exceeding catalog max wattage caps to 1000 and shows status notice
    fireEvent.change(wattInput, { target: { value: '123456' } })
    expect(wattInput.value).toBe('1000')
    const wattStatus = screen.getByText(
      /Maximum wattage is capped at 1,000W, the highest wattage available in our catalog\./i
    )
    expect(wattStatus.getAttribute('role')).toBe('status')

    // Exceeding max quantity caps to 500 and shows status notice
    fireEvent.change(qtyInput, { target: { value: '5000' } })
    expect(qtyInput.value).toBe('500')
    const qtyStatus = screen.getByText(
      /Maximum quantity is capped at 500 units\. Enter 500 and contact the owner for larger orders\./i
    )
    expect(qtyStatus.getAttribute('role')).toBe('status')

    // Reset fields clears both cap notices
    fireEvent.click(screen.getByRole('button', { name: /Reset fields/i }))
    expect(wattInput.value).toBe('300')
    expect(qtyInput.value).toBe('1')
    expect(screen.queryByText(/Maximum wattage is capped at/i)).toBeNull()
    expect(screen.queryByText(/Maximum quantity is capped at/i)).toBeNull()

    // Capped values remain submittable
    fireEvent.change(wattInput, { target: { value: '10000' } })
    fireEvent.change(qtyInput, { target: { value: '999' } })
    expect(wattInput.value).toBe('1000')
    expect(qtyInput.value).toBe('500')
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))
    expect(screen.getByText('Your best matches')).toBeTruthy()
  })

  it('dynamically caps wattage to the highest solar wattage in the provided database catalog', () => {
    const customCatalog = [
      ...TEST_PRODUCTS.filter((p) => p.watt <= 500),
      {
        id: 99,
        name: 'Industrial Solar Mast 1200W',
        type: 'Industrial Solar Mast',
        watt: 1200,
        min_price: 8000,
        max_price: 10000,
        price_range: '8000-10000',
        waterproof_grade: 'IP67',
        solar_panel: 'Monocrystalline',
        in_stock: true,
        stock_quantity: 4,
      },
    ]

    render(
      <MemoryRouter>
        <MultiCriteriaMatchModal isOpen onClose={vi.fn()} products={customCatalog} />
      </MemoryRouter>
    )

    const wattInput = screen.getByLabelText('Wattage')
    fireEvent.change(wattInput, { target: { value: '1500' } })
    expect(wattInput.value).toBe('1200')
    expect(
      screen.getByText(/Maximum wattage is capped at 1,200W, the highest wattage available in our catalog\./i)
    ).toBeTruthy()

    // Clicking a preset pill clears the cap notice
    fireEvent.click(screen.getByRole('button', { name: '500W' }))
    expect(wattInput.value).toBe('500')
    expect(screen.queryByText(/Maximum wattage is capped at/i)).toBeNull()
  })

  it('explains in the Quantity tooltip that orders over 500 units should enter 500 and contact the owner in both /match and /browse modal', () => {
    const { unmount } = render(<MatcherHarness />)

    fireEvent.click(screen.getByRole('button', { name: 'About Quantity' }))
    const directTooltip = screen.getByRole('tooltip')
    expect(within(directTooltip).getByText(/Need more than 500\?/i)).toBeTruthy()
    expect(within(directTooltip).getByText(/Enter 500 and contact the owner/i)).toBeTruthy()

    unmount()

    render(
      <MemoryRouter>
        <MultiCriteriaMatchModal isOpen onClose={vi.fn()} products={TEST_PRODUCTS} />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'About Quantity' }))
    const modalTooltip = screen.getByRole('tooltip')
    expect(within(modalTooltip).getByText(/Need more than 500\?/i)).toBeTruthy()
    expect(within(modalTooltip).getByText(/Enter 500 and contact the owner/i)).toBeTruthy()
  })
})

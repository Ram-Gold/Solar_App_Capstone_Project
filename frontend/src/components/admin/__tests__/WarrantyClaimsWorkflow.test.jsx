import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import WarrantyClaimsScreen from '../WarrantyClaimsScreen'
import ClaimTrackerCard from '../../portal/ClaimTrackerCard'
import * as customerService from '../../../lib/customerService'

const { mockState, mockAuth, mockToast } = vi.hoisted(() => ({
  mockState: {
    claims: [],
  },
  mockAuth: {
    user: { id: 'staff-1', email: 'staff@jdsolar.ph' },
    role: 'staff',
    signOut: vi.fn(),
  },
  mockToast: {
    showToast: vi.fn(),
  },
}))

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => mockAuth,
}))

vi.mock('../../ui/toast', () => ({
  useToast: () => mockToast,
}))

vi.mock('../../../lib/customerService', async () => {
  const actual = await vi.importActual('../../../lib/customerService')
  return {
    ...actual,
    fetchAllWarrantyClaims: vi.fn(async () => ({ claims: mockState.claims, error: null })),
    updateClaimStatus: vi.fn(async (claimId, status, staffNotes) => {
      if (status === 'rejected' && !String(staffNotes || '').trim()) {
        return {
          data: null,
          error: new Error('A rejection reason is required in Technician Notes before declining a warranty claim.'),
        }
      }
      return { data: { id: claimId, status, staff_notes: staffNotes }, error: null }
    }),
    archiveWarrantyClaim: vi.fn(async () => ({ error: null })),
    restoreWarrantyClaim: vi.fn(async () => ({ error: null })),
    deleteWarrantyClaim: vi.fn(async () => ({ error: null })),
  }
})

function makeClaim(overrides = {}) {
  return {
    id: 'aaaa1111-2222-3333-4444-555566667777',
    status: 'in_review',
    issue_category: 'No Power / Won\'t Turn On',
    description: 'Light does not charge during midday sun.',
    media_urls: ['https://example.supabase.co/storage/v1/object/public/warranty-evidence/photo1.jpg'],
    staff_notes: '',
    created_at: '2026-11-20T08:00:00Z',
    updated_at: '2026-11-20T08:00:00Z',
    customer_purchases: {
      serial_number: 'SN-2026-001',
      branch_location: 'Quiapo',
      warranty_expires_at: '2028-11-20',
      customers: { full_name: 'Juan Dela Cruz', phone_number: '09171234567' },
      products: { name: 'Solar Street Light 300W', watt: 300 },
    },
    ...overrides,
  }
}

describe('Warranty Claim Statuses, Rejection Reason Enforcement & Customer Portal Tracker', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAuth.role = 'staff'
    mockAuth.user = { id: 'staff-1', email: 'staff@jdsolar.ph' }
    mockState.claims = [makeClaim()]
  })

  afterEach(() => {
    cleanup()
  })

  describe('ClaimTrackerCard across all 8 claim statuses', () => {
    const NON_REJECTED_CASES = [
      { status: 'pending', expectedBadge: 'Diagnostic Intake' },
      { status: 'in_review', expectedBadge: 'Diagnostic Intake' },
      { status: 'checking', expectedBadge: 'For Verification / Checking' },
      { status: 'approved', expectedBadge: 'Approved for Repair / Replacement' },
      { status: 'ready_for_release', expectedBadge: 'Ready for Release / Pickup' },
      { status: 'resolved', expectedBadge: 'Handover Complete' },
      { status: 'archived', expectedBadge: 'Archived / Concluded' },
    ]

    for (const { status, expectedBadge } of NON_REJECTED_CASES) {
      it(`renders "${expectedBadge}" badge and 3-step stepper without "Approved for Release" when status="${status}"`, () => {
        render(
          <ClaimTrackerCard
            claim={{
              id: 'bbbb2222-0000-0000-0000-000000000000',
              status,
              product_name: 'Solar Street Light 300W',
              issue_category: 'Battery / Rapid Discharge',
              description: 'Battery drops quickly after dusk.',
              created_at: '2026-11-20T08:00:00Z',
              media_urls: [],
              staff_notes: 'Bench check scheduled.',
            }}
          />
        )

        expect(screen.getAllByText(expectedBadge).length).toBeGreaterThanOrEqual(1)
        expect(screen.getByLabelText('Claim progress')).toBeTruthy()
        expect(screen.getByText('Approved / Ready for Pickup')).toBeTruthy()
        expect(screen.queryByText(/Approved for Release/i)).toBeNull()
        expect(screen.queryByText(/Cannot Resubmit/i)).toBeNull()
      })
    }

    it('hides stepper and displays Declined, Cannot Resubmit, Paid Repair Policy, and Technician Reason when status="rejected"', () => {
      render(
        <ClaimTrackerCard
          claim={{
            id: 'cccc3333-0000-0000-0000-000000000000',
            status: 'rejected',
            product_name: 'Solar Floodlight 200W',
            issue_category: 'Physical / Water Ingress',
            description: 'Shattered glass panel after accidental fall.',
            created_at: '2026-11-21T09:00:00Z',
            media_urls: ['https://example.supabase.co/storage/v1/object/public/warranty-evidence/broken.jpg'],
            staff_notes: 'Declined: Physical drop outside warranty terms. Paid branch repair is available.',
          }}
        />
      )

      expect(screen.getByText('Declined')).toBeTruthy()
      expect(screen.queryByLabelText('Claim progress')).toBeNull()
      expect(screen.getByText(/Warranty Claim Declined — Cannot Resubmit/i)).toBeTruthy()
      expect(screen.getByText(/Paid Repair Policy/i)).toBeTruthy()
      expect(screen.getByText(/Reason for Decline \(Store Technician\)/i)).toBeTruthy()
      expect(screen.getByText(/Declined: Physical drop outside warranty terms/i)).toBeTruthy()
      expect(screen.queryByText(/Approved for Release/i)).toBeNull()
    })
  })

  describe('WarrantyClaimsScreen — Rejection Reason & Stage Transition Enforcement', () => {
    it('requires a written rejection reason in the Inspector Drawer before saving status="rejected"', async () => {
      render(<WarrantyClaimsScreen />)

      await waitFor(() => {
        expect(screen.getByText('Juan Dela Cruz')).toBeTruthy()
      })

      // Open Inspector Drawer for the claim
      fireEvent.click(screen.getByText('Juan Dela Cruz'))

      const stageSelect = await screen.findByLabelText(/Target Ticket Stage/i)
      fireEvent.change(stageSelect, { target: { value: 'rejected' } })

      // Required indicator appears on Technician Notes
      expect(screen.getByText(/\(Required for Declined\)/i)).toBeTruthy()

      // Attempt saving with empty Technician Notes -> blocked
      fireEvent.click(screen.getByRole('button', { name: /Save Ticket/i }))
      expect(await screen.findByRole('alert')).toBeTruthy()
      expect(customerService.updateClaimStatus).not.toHaveBeenCalled()

      // Attempt saving with whitespace-only notes -> still blocked
      const notesInput = screen.getByLabelText(/Technician Notes/i)
      fireEvent.change(notesInput, { target: { value: '    ' } })
      fireEvent.click(screen.getByRole('button', { name: /Save Ticket/i }))
      expect(customerService.updateClaimStatus).not.toHaveBeenCalled()

      // Provide valid rejection reason -> succeeds
      fireEvent.change(notesInput, {
        target: { value: 'Declined: Shattered tempered glass from drop. Eligible for Paid Repair Policy.' },
      })
      fireEvent.click(screen.getByRole('button', { name: /Save Ticket/i }))

      await waitFor(() => {
        expect(customerService.updateClaimStatus).toHaveBeenCalledWith(
          'aaaa1111-2222-3333-4444-555566667777',
          'rejected',
          'Declined: Shattered tempered glass from drop. Eligible for Paid Repair Policy.'
        )
      })
    })

    it('advances a claim cleanly through every forward stage (in_review -> checking -> approved -> ready_for_release -> resolved)', async () => {
      render(<WarrantyClaimsScreen />)

      await waitFor(() => {
        expect(screen.getByText('Juan Dela Cruz')).toBeTruthy()
      })

      const stages = ['checking', 'approved', 'ready_for_release', 'resolved']
      for (const nextStage of stages) {
        const quickSelect = screen.getByLabelText(/Claim aaaa1111 status/i)
        fireEvent.change(quickSelect, { target: { value: nextStage } })

        fireEvent.click(await screen.findByRole('button', { name: /Save Changes \(1\)/i }))
        const confirmDialog = await screen.findByRole('dialog')
        fireEvent.click(within(confirmDialog).getByRole('button', { name: /Confirm & Save/i }))

        await waitFor(() => {
          expect(customerService.updateClaimStatus).toHaveBeenCalledWith(
            'aaaa1111-2222-3333-4444-555566667777',
            nextStage,
            ''
          )
        })
      }

      // Once Handover Complete (resolved), Staff cannot change status further
      const finalSelect = screen.getByLabelText(/Claim aaaa1111 status/i)
      expect(finalSelect.disabled).toBe(true)
    })

    it('opens the Decline Warranty Claim dialog when Staff selects Declined from the Table quick-select and requires a reason before staging/saving', async () => {
      mockState.claims = [makeClaim({ status: 'checking' })]
      render(<WarrantyClaimsScreen />)

      await waitFor(() => {
        expect(screen.getByText('Juan Dela Cruz')).toBeTruthy()
      })

      const quickSelect = screen.getByLabelText(/Claim aaaa1111 status/i)
      fireEvent.change(quickSelect, { target: { value: 'rejected' } })

      // Decline modal opens and Stage Decline button is disabled until reason is entered
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('Decline Warranty Claim')).toBeTruthy()
      const stageDeclineBtn = within(dialog).getByRole('button', { name: /Stage Decline/i })
      expect(stageDeclineBtn.disabled).toBe(true)

      const reasonField = within(dialog).getByLabelText(/Rejection Reason/i)
      fireEvent.change(reasonField, {
        target: { value: 'Declined: Tampered battery compartment. Paid branch servicing available.' },
      })
      expect(stageDeclineBtn.disabled).toBe(false)

      fireEvent.click(stageDeclineBtn)

      // Staged changes bar appears -> Save Changes -> Confirm & Save
      const saveChangesBtn = await screen.findByRole('button', { name: /Save Changes \(1\)/i })
      fireEvent.click(saveChangesBtn)

      const confirmDialog = await screen.findByRole('dialog')
      expect(within(confirmDialog).getByText(/Tampered battery compartment/i)).toBeTruthy()
      fireEvent.click(within(confirmDialog).getByRole('button', { name: /Confirm & Save/i }))

      await waitFor(() => {
        expect(customerService.updateClaimStatus).toHaveBeenCalledWith(
          'aaaa1111-2222-3333-4444-555566667777',
          'rejected',
          'Declined: Tampered battery compartment. Paid branch servicing available.'
        )
      })
    })

    it('locks Staff out of backward transitions and late declines once a claim is approved', async () => {
      mockAuth.role = 'staff'
      mockState.claims = [makeClaim({ status: 'approved', staff_notes: 'Replacement authorized.' })]
      render(<WarrantyClaimsScreen />)

      await waitFor(() => {
        expect(screen.getByText('Juan Dela Cruz')).toBeTruthy()
      })

      const quickSelect = screen.getByLabelText(/Claim aaaa1111 status/i)
      const options = Array.from(quickSelect.querySelectorAll('option'))
      const optionByVal = Object.fromEntries(options.map((o) => [o.value, o]))

      // Backward stages and late decline must be disabled for Staff
      expect(optionByVal.in_review.disabled).toBe(true)
      expect(optionByVal.checking.disabled).toBe(true)
      expect(optionByVal.rejected.disabled).toBe(true)

      // Forward stages remain enabled for Staff
      expect(optionByVal.ready_for_release.disabled).toBe(false)
      expect(optionByVal.resolved.disabled).toBe(false)
    })

    it('allows Admin stage reversal only with a required override reason appended to Technician Notes', async () => {
      mockAuth.role = 'admin'
      mockAuth.user = { id: 'admin-1', email: 'admin@jdsolar.ph' }
      mockState.claims = [makeClaim({ status: 'approved', staff_notes: 'Initial approval.' })]
      render(<WarrantyClaimsScreen />)

      await waitFor(() => {
        expect(screen.getByText('Juan Dela Cruz')).toBeTruthy()
      })

      const quickSelect = screen.getByLabelText(/Claim aaaa1111 status/i)
      fireEvent.change(quickSelect, { target: { value: 'checking' } })

      const overrideDialog = await screen.findByRole('dialog')
      expect(within(overrideDialog).getByText('Admin Stage Reversal Override')).toBeTruthy()
      const stageReversalBtn = within(overrideDialog).getByRole('button', { name: /Stage Reversal/i })
      expect(stageReversalBtn.disabled).toBe(true)

      fireEvent.change(within(overrideDialog).getByLabelText(/Override Reason/i), {
        target: { value: 'Re-checking battery cell voltage on bench' },
      })
      expect(stageReversalBtn.disabled).toBe(false)
      fireEvent.click(stageReversalBtn)

      fireEvent.click(await screen.findByRole('button', { name: /Save Changes \(1\)/i }))
      const confirmDialog = await screen.findByRole('dialog')
      fireEvent.click(within(confirmDialog).getByRole('button', { name: /Confirm & Save/i }))

      await waitFor(() => {
        expect(customerService.updateClaimStatus).toHaveBeenCalledWith(
          'aaaa1111-2222-3333-4444-555566667777',
          'checking',
          expect.stringMatching(/Initial approval\.\n\[ADMIN OVERRIDE .*\] Approved for Repair \/ Replacement -> For Verification \/ Checking: Re-checking battery cell voltage on bench/)
        )
      })
    })
  })
})

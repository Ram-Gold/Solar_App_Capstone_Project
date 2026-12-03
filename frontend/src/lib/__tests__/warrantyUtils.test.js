import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  CLAIM_STATUSES,
  CUSTOMER_CLAIM_STEPS,
  DECLINE_REASON_PRESETS,
  formatDate,
  calculateExpiryDate,
  getRemainingDays,
  isWarrantyActive,
  formatRemainingText,
  getClaimStatusMeta,
  normalizeClaimStatus,
  getCustomerClaimStepIndex,
  requiresDeclineReason,
  isForwardClaimTransition,
  isCompletedClaimStage,
  isClaimTransitionAllowed,
  validateClaimTransitionUpdate,
  appendAdminOverrideNote,
} from '../warrantyUtils'

describe('warrantyUtils', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('formats dates and handles empty values', () => {
    expect(formatDate('')).toBe('N/A')
    expect(formatDate(null)).toBe('N/A')
    expect(formatDate('2026-06-01')).toContain('2026')
  })

  it('calculates expiry date by adding warrantyMonths', () => {
    expect(calculateExpiryDate('2026-01-15', 12)).toBe('2027-01-15')
    expect(calculateExpiryDate('2026-01-15', 24)).toBe('2028-01-15')
  })

  it('computes remaining days and active status accurately', () => {
    expect(getRemainingDays(null)).toBe(0)
    expect(isWarrantyActive('2026-05-01')).toBe(false)
    expect(getRemainingDays('2026-05-01')).toBe(0)

    expect(isWarrantyActive('2026-06-11')).toBe(true)
    expect(getRemainingDays('2026-06-11')).toBeGreaterThanOrEqual(10)
  })

  it('formats remaining warranty text for expired, days, and months', () => {
    expect(formatRemainingText(0)).toBe('Warranty Expired')
    expect(formatRemainingText(1)).toBe('1 day remaining')
    expect(formatRemainingText(14)).toBe('14 days remaining')
    expect(formatRemainingText(30)).toBe('1 month remaining')
    expect(formatRemainingText(70)).toBe('~2 mos 10 days remaining')
    expect(formatRemainingText(60)).toBe('~2 months remaining')
  })

  it('returns canonical six-stage status labels and never uses the retired "Approved for Release" phrase', () => {
    expect(getClaimStatusMeta('pending').label).toBe('Diagnostic Intake')
    expect(getClaimStatusMeta('in_review').label).toBe('Diagnostic Intake')
    expect(getClaimStatusMeta('checking').label).toBe('For Verification / Checking')
    expect(getClaimStatusMeta('checking').nextAction).toContain('bench test')
    expect(getClaimStatusMeta('approved').label).toBe('Approved for Repair / Replacement')
    expect(getClaimStatusMeta('ready_for_release').label).toBe('Ready for Release / Pickup')
    expect(getClaimStatusMeta('resolved').label).toBe('Handover Complete')
    expect(getClaimStatusMeta('rejected').label).toBe('Declined')
    expect(getClaimStatusMeta('archived').label).toBe('Archived / Concluded')
    expect(getClaimStatusMeta('custom_state').label).toBe('custom_state')
    expect(getClaimStatusMeta('').label).toBe('Pending')

    const allLabels = [
      ...Object.values(CLAIM_STATUSES).map((s) => s.label),
      ...CUSTOMER_CLAIM_STEPS.map((s) => s.label),
    ]
    for (const label of allLabels) {
      expect(label.toLowerCase()).not.toContain('approved for release')
    }
    expect(CUSTOMER_CLAIM_STEPS.map((s) => s.label)).toEqual([
      'Diagnostic Intake',
      'Approved / Ready for Pickup',
      'Handover Complete',
    ])
  })

  it('normalizes legacy pending/empty status to in_review and maps all statuses to customer stepper index', () => {
    expect(normalizeClaimStatus(undefined)).toBe('in_review')
    expect(normalizeClaimStatus('')).toBe('in_review')
    expect(normalizeClaimStatus('pending')).toBe('in_review')
    expect(normalizeClaimStatus('checking')).toBe('checking')

    expect(getCustomerClaimStepIndex(undefined)).toBe(0)
    expect(getCustomerClaimStepIndex('pending')).toBe(0)
    expect(getCustomerClaimStepIndex('in_review')).toBe(0)
    expect(getCustomerClaimStepIndex('checking')).toBe(0)
    expect(getCustomerClaimStepIndex('approved')).toBe(1)
    expect(getCustomerClaimStepIndex('ready_for_release')).toBe(1)
    expect(getCustomerClaimStepIndex('resolved')).toBe(2)
    expect(getCustomerClaimStepIndex('archived')).toBe(2)
    expect(getCustomerClaimStepIndex('rejected')).toBe(-1)
  })

  it('enforces exhaustive forward-only claim transition matrix for Staff and Admin override rules', () => {
    const ALL_STAGES = [
      'pending',
      'in_review',
      'checking',
      'approved',
      'ready_for_release',
      'resolved',
      'rejected',
      'archived',
    ]

    const EXPECTED_STAFF_FORWARD = {
      pending: ['checking', 'approved', 'ready_for_release', 'resolved', 'rejected'],
      in_review: ['checking', 'approved', 'ready_for_release', 'resolved', 'rejected'],
      checking: ['approved', 'ready_for_release', 'resolved', 'rejected'],
      approved: ['ready_for_release', 'resolved'],
      ready_for_release: ['resolved'],
      resolved: [],
      rejected: [],
      archived: [],
    }

    for (const from of ALL_STAGES) {
      const allowedTargets = new Set(EXPECTED_STAFF_FORWARD[from])
      for (const to of ALL_STAGES) {
        const expectedForward = allowedTargets.has(normalizeClaimStatus(to)) && normalizeClaimStatus(from) !== normalizeClaimStatus(to)
        expect(isForwardClaimTransition(from, to)).toBe(expectedForward)

        const staffResult = isClaimTransitionAllowed({ fromStatus: from, toStatus: to, isAdmin: false })
        expect(staffResult).toEqual({
          allowed: expectedForward,
          requiresOverride: false,
        })

        const adminResult = isClaimTransitionAllowed({ fromStatus: from, toStatus: to, isAdmin: true })
        if (normalizeClaimStatus(from) === normalizeClaimStatus(to)) {
          expect(adminResult).toEqual({ allowed: false, requiresOverride: false })
        } else if (expectedForward) {
          expect(adminResult).toEqual({ allowed: true, requiresOverride: false })
        } else {
          expect(adminResult).toEqual({ allowed: true, requiresOverride: true })
        }
      }
    }
  })

  it('tracks completed prior stages accurately across active and terminal statuses', () => {
    expect(isCompletedClaimStage('in_review', 'in_review')).toBe(false)
    expect(isCompletedClaimStage('checking', 'in_review')).toBe(true)
    expect(isCompletedClaimStage('approved', 'in_review')).toBe(true)
    expect(isCompletedClaimStage('approved', 'checking')).toBe(true)
    expect(isCompletedClaimStage('approved', 'approved')).toBe(false)
    expect(isCompletedClaimStage('resolved', 'ready_for_release')).toBe(true)
    expect(isCompletedClaimStage('rejected', 'in_review')).toBe(false)
    expect(isCompletedClaimStage('archived', 'resolved')).toBe(false)
  })

  it('validates rejection reasons and admin override reasons strictly on status updates', () => {
    expect(requiresDeclineReason('rejected')).toBe(true)
    expect(requiresDeclineReason('approved')).toBe(false)
    expect(DECLINE_REASON_PRESETS.length).toBeGreaterThanOrEqual(3)

    // Staff declining without a reason is blocked
    expect(
      validateClaimTransitionUpdate({
        fromStatus: 'checking',
        toStatus: 'rejected',
        isAdmin: false,
        staffNotes: '   ',
      })
    ).toMatchObject({ valid: false, code: 'DECLINE_REASON_REQUIRED' })

    // Staff declining with a reason succeeds
    expect(
      validateClaimTransitionUpdate({
        fromStatus: 'checking',
        toStatus: 'rejected',
        isAdmin: false,
        staffNotes: 'Cracked solar glass caused by drop. Paid repair available.',
      })
    ).toMatchObject({ valid: true, requiresOverride: false })

    // Staff cannot decline an already-approved claim even with notes
    expect(
      validateClaimTransitionUpdate({
        fromStatus: 'approved',
        toStatus: 'rejected',
        isAdmin: false,
        staffNotes: 'Attempting late decline',
      })
    ).toMatchObject({ valid: false, code: 'TRANSITION_LOCKED' })

    // Admin reversing approved -> rejected requires BOTH overrideReason and technician staffNotes
    expect(
      validateClaimTransitionUpdate({
        fromStatus: 'approved',
        toStatus: 'rejected',
        isAdmin: true,
        staffNotes: 'Tampering found during prep',
        overrideReason: '',
      })
    ).toMatchObject({ valid: false, code: 'OVERRIDE_REASON_REQUIRED', requiresOverride: true })

    expect(
      validateClaimTransitionUpdate({
        fromStatus: 'approved',
        toStatus: 'rejected',
        isAdmin: true,
        staffNotes: '   ',
        overrideReason: 'Bench supervisor review',
      })
    ).toMatchObject({ valid: false, code: 'DECLINE_REASON_REQUIRED', requiresOverride: true })

    expect(
      validateClaimTransitionUpdate({
        fromStatus: 'approved',
        toStatus: 'rejected',
        isAdmin: true,
        staffNotes: 'Seal broken by unauthorized disassembly. Paid repair available.',
        overrideReason: 'Bench supervisor re-inspection',
      })
    ).toMatchObject({ valid: true, requiresOverride: true })

    // Updating an already-declined claim cannot clear out technician notes
    expect(
      validateClaimTransitionUpdate({
        fromStatus: 'rejected',
        toStatus: 'rejected',
        isAdmin: true,
        staffNotes: '',
      })
    ).toMatchObject({ valid: false, code: 'DECLINE_REASON_REQUIRED' })

    const note = appendAdminOverrideNote('Initial bench test', {
      fromStatus: 'approved',
      toStatus: 'checking',
      reason: 'Need voltage re-test',
    })
    expect(note).toContain('Initial bench test')
    expect(note).toContain('[ADMIN OVERRIDE')
    expect(note).toContain('Approved for Repair / Replacement -> For Verification / Checking: Need voltage re-test')
  })
})

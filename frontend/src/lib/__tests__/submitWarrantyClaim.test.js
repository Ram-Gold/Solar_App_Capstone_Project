import { describe, it, expect, vi, beforeEach } from 'vitest'

const { rpcMock, fromMock, storageFromMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  fromMock: vi.fn(),
  storageFromMock: vi.fn(),
}))

vi.mock('../supabaseClient', () => ({
  supabase: {
    rpc: rpcMock,
    from: fromMock,
    storage: {
      from: storageFromMock,
    },
  },
  createIsolatedAuthClient: vi.fn(),
}))

import { submitWarrantyClaim, uploadEvidenceFile, updateClaimStatus } from '../customerService'

const VALID_EVIDENCE_URL =
  'https://example.supabase.co/storage/v1/object/public/warranty-evidence/claims/evidence_1.jpg'

describe('submitWarrantyClaim per-purchase & Fault Evidence enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects claims with missing, empty, invalid, or >4 Fault Evidence URLs before calling RPC or DB', async () => {
    await expect(
      submitWarrantyClaim({
        token: 'tok-1',
        purchaseId: 'pur-1',
        issueCategory: 'No Power',
        description: 'Unit will not turn on.',
      })
    ).rejects.toThrow(/At least one Fault Evidence photo/i)

    await expect(
      submitWarrantyClaim({
        token: 'tok-1',
        purchaseId: 'pur-1',
        issueCategory: 'No Power',
        description: 'Unit will not turn on.',
        mediaUrls: [],
      })
    ).rejects.toThrow(/At least one Fault Evidence photo/i)

    await expect(
      submitWarrantyClaim({
        token: 'tok-1',
        purchaseId: 'pur-1',
        issueCategory: 'No Power',
        description: 'Unit will not turn on.',
        mediaUrls: ['not-a-valid-url'],
      })
    ).rejects.toThrow(/valid uploaded photo URL/i)

    await expect(
      submitWarrantyClaim({
        token: 'tok-1',
        purchaseId: 'pur-1',
        issueCategory: 'No Power',
        description: 'Unit will not turn on.',
        mediaUrls: [
          `${VALID_EVIDENCE_URL}?1`,
          `${VALID_EVIDENCE_URL}?2`,
          `${VALID_EVIDENCE_URL}?3`,
          `${VALID_EVIDENCE_URL}?4`,
          `${VALID_EVIDENCE_URL}?5`,
        ],
      })
    ).rejects.toThrow(/At least one Fault Evidence photo \(up to 4\)/i)

    expect(rpcMock).not.toHaveBeenCalled()
    expect(fromMock).not.toHaveBeenCalled()
  })

  it('rejects non-image files and photos over 10MB in uploadEvidenceFile before hitting storage', async () => {
    const videoFile = new File(['vid'], 'clip.mp4', { type: 'video/mp4' })
    await expect(uploadEvidenceFile(videoFile)).rejects.toThrow(/JPG, PNG, or WebP/i)

    const largePhoto = new File(['img'], 'huge.jpg', { type: 'image/jpeg' })
    Object.defineProperty(largePhoto, 'size', { value: 11 * 1024 * 1024 })
    await expect(uploadEvidenceFile(largePhoto)).rejects.toThrow(/10MB limit/i)

    expect(storageFromMock).not.toHaveBeenCalled()
  })

  it('throws the RPC error immediately without falling back to direct insert when this purchase already has a claim', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        success: false,
        error: 'A warranty claim has already been filed for this purchased product.',
      },
      error: null,
    })

    await expect(
      submitWarrantyClaim({
        token: 'tok-1',
        purchaseId: 'pur-claimed',
        issueCategory: 'No Power',
        description: 'Unit does not turn on at dusk.',
        mediaUrls: [VALID_EVIDENCE_URL],
      })
    ).rejects.toThrow('A warranty claim has already been filed for this purchased product.')

    expect(fromMock).not.toHaveBeenCalled()
  })

  it('succeeds via RPC for a second unclaimed purchase even when the customer has a claim on another unit', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        success: true,
        claim_id: 'claim-unit-2',
      },
      error: null,
    })

    const res = await submitWarrantyClaim({
      token: 'tok-1',
      purchaseId: 'pur-unclaimed-2',
      issueCategory: 'Battery / Rapid Discharge',
      description: 'Shuts off after 2 hours.',
      mediaUrls: [VALID_EVIDENCE_URL],
    })

    expect(res).toEqual({ success: true, claimId: 'claim-unit-2' })
    expect(rpcMock).toHaveBeenCalledWith('submit_warranty_claim', {
      p_token: 'tok-1',
      p_purchase_id: 'pur-unclaimed-2',
      p_category: 'Battery / Rapid Discharge',
      p_description: 'Shuts off after 2 hours.',
      p_media_urls: [VALID_EVIDENCE_URL],
    })
  })

  it('checks only the target purchase_id (not the whole account) during direct-insert fallback', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'Could not find the function public.submit_warranty_claim in the schema cache' },
    })

    const eqSpy = vi.fn().mockReturnValue({
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    })
    const insertSingleSpy = vi.fn().mockResolvedValue({
      data: { id: 'fallback-claim-2' },
      error: null,
    })

    fromMock.mockImplementation((table) => {
      if (table === 'warranty_claims') {
        return {
          select: vi.fn().mockReturnValue({ eq: eqSpy }),
          insert: vi.fn().mockReturnValue({
            select: vi.fn().mockReturnValue({ single: insertSingleSpy }),
          }),
        }
      }
      throw new Error(`Unexpected table query during per-purchase fallback: ${table}`)
    })

    const res = await submitWarrantyClaim({
      token: 'tok-1',
      purchaseId: 'pur-unclaimed-2',
      issueCategory: 'No Power',
      description: 'Second unit failure.',
      mediaUrls: [VALID_EVIDENCE_URL],
    })

    expect(res).toEqual({ success: true, claimId: 'fallback-claim-2' })
    expect(eqSpy).toHaveBeenCalledWith('purchase_id', 'pur-unclaimed-2')
  })

  it('rejects duplicate claims on the same purchase_id during direct-insert fallback', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { message: 'function submit_warranty_claim does not exist' },
    })

    const insertSpy = vi.fn()
    fromMock.mockImplementation((table) => {
      if (table === 'warranty_claims') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue({ data: [{ id: 'existing-claim' }], error: null }),
            }),
          }),
          insert: insertSpy,
        }
      }
      throw new Error(`Unexpected table query: ${table}`)
    })

    await expect(
      submitWarrantyClaim({
        token: 'tok-1',
        purchaseId: 'pur-claimed',
        issueCategory: 'No Power',
        description: 'Duplicate fallback attempt.',
        mediaUrls: [VALID_EVIDENCE_URL],
      })
    ).rejects.toThrow('A warranty claim has already been filed for this purchased product.')

    expect(insertSpy).not.toHaveBeenCalled()
  })

  it('rejects updateClaimStatus to "rejected" when rejection reason is empty or whitespace without hitting Supabase', async () => {
    const resEmpty = await updateClaimStatus('claim-1', 'rejected', '')
    expect(resEmpty.data).toBeNull()
    expect(resEmpty.error?.message).toMatch(/rejection reason is required/i)

    const resSpaces = await updateClaimStatus('claim-1', 'rejected', '   \n\t ')
    expect(resSpaces.data).toBeNull()
    expect(resSpaces.error?.message).toMatch(/rejection reason is required/i)

    expect(fromMock).not.toHaveBeenCalled()
  })

  it('allows updateClaimStatus to "rejected" when a valid rejection reason is provided', async () => {
    const singleSpy = vi.fn().mockResolvedValue({
      data: { id: 'claim-1', status: 'rejected', staff_notes: 'Cracked glass from impact.' },
      error: null,
    })
    fromMock.mockReturnValue({
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({ single: singleSpy }),
        }),
      }),
    })

    const res = await updateClaimStatus('claim-1', 'rejected', 'Cracked glass from impact.')
    expect(res.error).toBeNull()
    expect(res.data).toMatchObject({ id: 'claim-1', status: 'rejected' })
    expect(fromMock).toHaveBeenCalledWith('warranty_claims')
  })
})

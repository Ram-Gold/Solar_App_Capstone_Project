import { describe, it, expect, vi, beforeEach } from 'vitest'

const mockRpc = vi.fn()
const mockFrom = vi.fn()
const mockSignInWithPassword = vi.fn()
const mockIsolatedSignUp = vi.fn()
const mockIsolatedSignInWithPassword = vi.fn()
const mockIsolatedUpdateUser = vi.fn()

vi.mock('../supabaseClient', () => ({
  supabase: {
    rpc: (...args) => mockRpc(...args),
    from: (...args) => mockFrom(...args),
    auth: {
      signInWithPassword: (...args) => mockSignInWithPassword(...args),
    },
  },
  createIsolatedAuthClient: () => ({
    auth: {
      signUp: (...args) => mockIsolatedSignUp(...args),
      signInWithPassword: (...args) => mockIsolatedSignInWithPassword(...args),
      updateUser: (...args) => mockIsolatedUpdateUser(...args),
    },
  }),
}))

import {
  getCustomerAuthStatus,
  loginCustomerWithPassword,
  setCustomerPassword,
} from '../customerService'

describe('customerAuthStatus & password protection', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
  })

  it('returns found: true and hides email when get_customer_auth_status RPC reports has_password: true', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        found: true,
        has_password: true,
        email: null,
        email_confirmed: true,
        email_confirmation_status: 'confirmed',
      },
      error: null,
    })

    const status = await getCustomerAuthStatus('token-abc')
    expect(status).toEqual({
      found: true,
      hasPassword: true,
      email: null,
      emailConfirmed: true,
      emailConfirmationStatus: 'confirmed',
    })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('returns found: false immediately when get_customer_auth_status RPC reports found: false', async () => {
    mockRpc.mockResolvedValueOnce({
      data: {
        found: false,
        has_password: false,
        email: null,
        email_confirmed: false,
        email_confirmation_status: 'unconfirmed',
      },
      error: null,
    })

    const status = await getCustomerAuthStatus('missing-token')
    expect(status).toEqual({
      found: false,
      hasPassword: false,
      email: null,
      emailConfirmed: false,
      emailConfirmationStatus: 'unconfirmed',
    })
    expect(mockFrom).not.toHaveBeenCalled()
  })

  it('returns found: false when RPC errors and fallback table lookup finds no customer', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'Could not find function' },
    })

    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null })
    const eq = vi.fn().mockReturnValue({ maybeSingle })
    const select = vi.fn().mockReturnValue({ eq })
    mockFrom.mockReturnValue({ select })

    const status = await getCustomerAuthStatus('unknown-token')
    expect(status.found).toBe(false)
    expect(status.hasPassword).toBe(false)
  })

  it('backfills customers.user_id on loginCustomerWithPassword when custRow.user_id is null', async () => {
    mockSignInWithPassword.mockResolvedValueOnce({
      data: { user: { id: 'auth-user-77', email: 'cust@example.com' } },
      error: null,
    })

    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cust-row-1',
        user_id: null,
        email: 'cust@example.com',
        access_token: 'cust-token-77',
      },
      error: null,
    })
    const orFn = vi.fn().mockReturnValue({ maybeSingle })
    const selectFn = vi.fn().mockReturnValue({ or: orFn })

    const isFn = vi.fn().mockResolvedValue({ error: null })
    const eqFn = vi.fn().mockReturnValue({ is: isFn })
    const updateFn = vi.fn().mockReturnValue({ eq: eqFn })

    mockFrom.mockImplementation(() => ({
      select: selectFn,
      update: updateFn,
    }))

    const res = await loginCustomerWithPassword('cust@example.com', 'Secret123!')
    expect(res.token).toBe('cust-token-77')
    expect(res.customer.user_id).toBe('auth-user-77')
    expect(updateFn).toHaveBeenCalledWith({ user_id: 'auth-user-77' })
    expect(eqFn).toHaveBeenCalledWith('id', 'cust-row-1')
    expect(isFn).toHaveBeenCalledWith('user_id', null)
  })

  it('rejects setCustomerPassword without calling activate_customer_account if cust.user_id is set and currentPassword is null', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cust-row-2',
        user_id: 'existing-auth-user',
        email: 'existing@example.com',
        full_name: 'Existing User',
        phone_number: '09171234567',
        access_token: 'cust-token-2',
      },
      error: null,
    })
    const eqFn = vi.fn().mockReturnValue({ maybeSingle })
    const selectFn = vi.fn().mockReturnValue({ eq: eqFn })
    mockFrom.mockReturnValue({ select: selectFn })

    await expect(
      setCustomerPassword({
        token: 'cust-token-2',
        email: 'existing@example.com',
        password: 'NewPassword123',
        currentPassword: null,
      })
    ).rejects.toThrow('Current password is required to change your password.')

    expect(mockRpc).not.toHaveBeenCalled()
  })

  it('passes p_password: null to activate_customer_account when signUp creates a brand-new user with identities', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cust-row-3',
        user_id: null,
        email: 'brandnew@example.com',
        full_name: 'Brand New',
        phone_number: '09171234567',
        access_token: 'cust-token-3',
      },
      error: null,
    })
    const eqFn = vi.fn().mockReturnValue({ maybeSingle })
    const selectFn = vi.fn().mockReturnValue({ eq: eqFn })
    mockFrom.mockReturnValue({ select: selectFn })

    mockIsolatedSignUp.mockResolvedValueOnce({
      data: {
        user: {
          id: 'new-auth-99',
          identities: [{ id: 'ident-1' }],
        },
      },
      error: null,
    })
    mockRpc.mockResolvedValueOnce({
      data: { success: true, customer_id: 'cust-row-3', user_id: 'new-auth-99' },
      error: null,
    })

    const res = await setCustomerPassword({
      token: 'cust-token-3',
      email: 'brandnew@example.com',
      password: 'BrandNewPass123!',
    })

    expect(res.success).toBe(true)
    expect(mockRpc).toHaveBeenCalledWith('activate_customer_account', {
      p_access_token: 'cust-token-3',
      p_user_id: 'new-auth-99',
      p_email: 'brandnew@example.com',
      p_password: null,
    })
  })

  it('treats signUp with empty identities as already-registered (p_user_id: null) and surfaces RPC error', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: 'cust-row-4',
        user_id: null,
        email: 'already@example.com',
        full_name: 'Already Registered',
        phone_number: '09171234567',
        access_token: 'cust-token-4',
      },
      error: null,
    })
    const eqFn = vi.fn().mockReturnValue({ maybeSingle })
    const selectFn = vi.fn().mockReturnValue({ eq: eqFn })
    mockFrom.mockReturnValue({ select: selectFn })

    mockIsolatedSignUp.mockResolvedValueOnce({
      data: {
        user: {
          id: 'obfuscated-id',
          identities: [],
        },
      },
      error: null,
    })
    mockRpc.mockResolvedValueOnce({
      data: {
        success: false,
        error: 'This account already has a password configured. Please sign in with your existing password or use Forgot Password.',
      },
      error: null,
    })

    await expect(
      setCustomerPassword({
        token: 'cust-token-4',
        email: 'already@example.com',
        password: 'AttemptedOverride123!',
      })
    ).rejects.toThrow('This account already has a password configured.')

    expect(mockRpc).toHaveBeenCalledWith('activate_customer_account', {
      p_access_token: 'cust-token-4',
      p_user_id: null,
      p_email: 'already@example.com',
      p_password: 'AttemptedOverride123!',
    })
  })
})

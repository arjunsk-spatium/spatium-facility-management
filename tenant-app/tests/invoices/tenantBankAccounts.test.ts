import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useTenantService } from '../../composables/tenantService'

const mockFetch = vi.fn()
const B = '/api/portal/tenants/bank-accounts/'

describe('tenantService bank accounts', () => {
  beforeEach(() => {
    mockFetch.mockReset().mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ success: true, data: { id: 'b1' } }) }))
    vi.stubGlobal('fetch', mockFetch)
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  })
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['createBankAccount', [{ bank_name: 'X' }], 'POST', B],
    ['updateBankAccount', ['b1', { bank_name: 'X' }], 'PATCH', `${B}b1/`],
    ['deleteBankAccount', ['b1'], 'DELETE', `${B}b1/`],
  ] as any[])('%s', async (fn, args, method, path) => {
    await (useTenantService() as any)[fn](...args)
    const [url, init] = mockFetch.mock.calls[0]!
    expect(new URL(url, 'http://x').pathname).toBe(path)
    expect(init.method).toBe(method)
  })
})

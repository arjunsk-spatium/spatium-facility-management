import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useUserService } from '../../composables/userService'

const KEYS = ['invoices', 'invoices-list', 'invoices-recurring', 'invoices-termsheets', 'invoices-tax-settings']
const mockFetch = vi.fn()
const respond = (data: any) => mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true, data }) })

describe('Invoices module keys', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch)
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  })
  afterEach(() => vi.unstubAllGlobals())

  const grant = (name: string, ...keys: string[]) => ({ name, permissions: keys.map(key => ({ key })) })
  const invoicesKeys = async (...submodules: any[]) => {
    respond([{ module: 'Invoices', submodules }])
    return (await useUserService().getUserModules()).modules
  }

  it('each link needs View on its submodule', async () => {
    expect(await invoicesKeys(grant('All Invoices', 'view', 'submit'))).toEqual(['invoices', 'invoices-list'])
    expect(await invoicesKeys(grant('Recurring Templates', 'view', 'generate'))).toEqual(['invoices', 'invoices-recurring'])
    expect(await invoicesKeys(grant('Tax Settings', 'view'))).toEqual(['invoices', 'invoices-tax-settings'])
    expect(await invoicesKeys(grant('Termsheet', 'create'))).toEqual([])
    const all = ['Termsheet', 'All Invoices', 'Recurring Templates', 'Tax Settings'].map(n => grant(n, 'view'))
    expect((await invoicesKeys(...all)).sort()).toEqual([...KEYS].sort())
  })

  it('the sidebar has no Rent or Consumption links', async () => {
    const { useModuleRegistry } = await import('../../composables/useModuleRegistry')
    const children = useModuleRegistry().getAllModules().find(m => m.key === 'invoices')!.children!
    expect(children.map(c => c.key)).toEqual(['invoices-list', 'invoices-recurring', 'invoices-termsheets', 'invoices-tax-settings'])
  })

  it('maps All Invoices to invoices-list permissions', async () => {
    respond([{ module: 'Invoices', submodules: [grant('All Invoices', 'view', 'approve')] }])
    expect((await useUserService().getUserModules()).permissions).toEqual(['invoices-list:view', 'invoices-list:approve'])
  })

  it('keeps the permission keys the buttons use', async () => {
    respond([{ module: 'Invoices', submodules: [grant('Recurring Invoice', 'view', 'pause_resume')] }])
    expect((await useUserService().getUserModules()).permissions).toEqual(['invoices-recurring:view', 'invoices-recurring:pause_resume'])
  })

  it.each(['Recurring Invoice', 'Recurring Templates'])('the menu says Recurring Templates; the %s submodule still maps to it', async (name) => {
    const { useModuleRegistry } = await import('../../composables/useModuleRegistry')
    const child = useModuleRegistry().getAllModules().find(m => m.key === 'invoices')!.children!.find(c => c.key === 'invoices-recurring')!
    expect(child.label).toBe('Recurring Templates')
    expect(await invoicesKeys(grant(name, 'view'))).toEqual(['invoices', 'invoices-recurring'])
  })

  it('shows backend submodule names with the app label', async () => {
    const { submoduleLabel } = await import('../../composables/useModuleRegistry')
    expect(submoduleLabel('Recurring Invoice')).toBe('Recurring Templates')
    expect(submoduleLabel('All Invoices')).toBe('All Invoices')
  })

  it.each([
    ['Management Staff', 'users-management'],
    ['User Management', 'user_management'],
  ])('keys the %s submodule as Manage Access expects', async (name, key) => {
    respond([{ module: 'User Management', submodules: [grant('Operational Staff', 'update'), grant(name, 'update', 'manage_access')] }])
    expect((await useUserService().getUserModules()).permissions).toEqual(['users-operational:update', `${key}:update`, `${key}:manage_access`])
  })

  it.each([
    ['no Invoices module', [{ module: 'Companies', submodules: [{ name: 'All Companies', permissions: [{ key: 'view' }] }] }]],
    ['Invoices without any permission', [{ module: 'Invoices', submodules: [{ name: 'All Invoices', permissions: [] }] }]],
  ])('exposes none: %s', async (_n, data) => {
    respond(data)
    const { modules } = await useUserService().getUserModules()
    expect(modules.filter(k => k.startsWith('invoices'))).toEqual([])
  })

  it('the module assignment list is not cut at the default page of 10', async () => {
    respond({ data: { results: [{ id: 'm', name: 'Invoices', submodules: [] }] } })
    expect(await useUserService().getAllSystemModules()).toHaveLength(1)
    const url = new URL(mockFetch.mock.calls.at(-1)![0], 'http://x')
    expect(url.pathname).toBe('/api/portal/modules/list/')
    expect(url.searchParams.get('page_size')).toBe('100')
  })
})

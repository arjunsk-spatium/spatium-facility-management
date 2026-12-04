import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import guard from '../../app/middleware/module-guard.global'
import { useModuleRegistry } from '../../composables/useModuleRegistry'

const { auth, navigate } = vi.hoisted(() => ({
  auth: { modules: [] as string[], isAuthenticated: true, isSpoc: false, fetchModules: async () => {}, hasModule: (m: string) => false },
  navigate: vi.fn((to: string) => to),
}))
mockNuxtImport('useAuthStore', () => () => auth)
mockNuxtImport('navigateTo', () => navigate)

const run = (path: string, modules: string[]) => {
  auth.modules = modules
  auth.hasModule = (m: string) => modules.includes(m)
  return (guard as any)({ path }, { path: '/' })
}

describe('Door Access menu and route guard', () => {
  beforeEach(() => navigate.mockClear())

  it('the Companies module has a Door Access child for /companies/doors', () => {
    const companies = useModuleRegistry().getAllModules().find(m => m.key === 'companies')!
    expect(companies.children).toContainEqual({ key: 'companies-door-access', label: 'Door Access', route: '/companies/doors' })
  })

  it('/companies/doors needs the Door Access submodule, not just Companies', async () => {
    await run('/companies/doors', ['companies', 'companies-list'])
    expect(navigate).toHaveBeenCalledWith('/dashboard')
    navigate.mockClear()
    await run('/companies/doors', ['companies', 'companies-door-access'])
    expect(navigate).not.toHaveBeenCalled()
  })

  it('the SPOC menu has Doors after Employees, with the key icon', () => {
    const keys = useModuleRegistry().getAllModules().map(m => m.key)
    expect(keys.indexOf('spoc_doors')).toBe(keys.indexOf('spoc_employees') + 1)
    expect(useModuleRegistry().getAllModules().find(m => m.key === 'spoc_doors'))
      .toEqual({ key: 'spoc_doors', label: 'Doors', icon: 'KeyOutlined', route: '/spoc/doors' })
  })

  it('/spoc/doors needs spoc_doors, not just the SPOC dashboard', async () => {
    auth.isSpoc = true
    await run('/spoc/doors', ['spoc_dashboard'])
    expect(navigate).toHaveBeenCalledWith('/spoc')
    navigate.mockClear()
    await run('/spoc/doors', ['spoc_dashboard', 'spoc_doors'])
    expect(navigate).not.toHaveBeenCalled()
    auth.isSpoc = false
  })

  it('other company pages still only need Companies', async () => {
    await run('/companies/abc', ['companies'])
    await run('/companies', ['companies'])
    expect(navigate).not.toHaveBeenCalled()
  })
})

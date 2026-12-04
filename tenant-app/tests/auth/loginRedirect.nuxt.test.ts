import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { createTestingPinia } from '@pinia/testing'
import auth from '../../app/middleware/auth'
import guard from '../../app/middleware/module-guard.global'
import Login from '../../app/pages/login.vue'
import { useAuthStore } from '../../stores/auth'

const { navigate, route } = vi.hoisted(() => ({
  navigate: vi.fn((to: any) => to),
  route: { path: '/login', query: {} as Record<string, any>, meta: {}, params: {} },
}))
mockNuxtImport('navigateTo', () => navigate)
mockNuxtImport('useRoute', () => () => route)

const setup = (state: any) => createTestingPinia({ createSpy: vi.fn, initialState: { auth: { user: {}, modules: [], ...state } } })
const to = (path: string): any => ({ path: path.split('?')[0], fullPath: path })
const login = (redirect: string) => ({ path: '/login', query: { redirect } })

describe('login redirect', () => {
  beforeEach(() => navigate.mockClear())

  it('remembers the path when logged out', async () => {
    setup({ token: null })
    expect(await auth(to('/invoices/abc'), to('/'))).toEqual(login('/invoices/abc'))
    expect(await guard(to('/invoices/abc?x=1'), to('/'))).toEqual(login('/invoices/abc?x=1'))
  })

  it('still protects restricted pages without the auth middleware', async () => {
    setup({ token: null })
    expect(await guard(to('/companies/1'), to('/'))).toEqual(login('/companies/1'))
  })

  it('leaves public pages alone', async () => {
    setup({ token: null })
    expect(await guard(to('/login'), to('/'))).toBeUndefined()
    expect(await guard(to('/public/visitor/1'), to('/'))).toBeUndefined()
  })

  it('remembers the path when the session expires while modules load', async () => {
    setup({ token: 't' })
    const store = useAuthStore()
    vi.mocked(store.fetchModules).mockImplementation(async () => { store.token = null })
    expect(await guard(to('/invoices/abc'), to('/'))).toEqual(login('/invoices/abc'))
  })

  it('gates /invoices on the module', async () => {
    setup({ token: 't', modules: ['companies'] })
    expect(await guard(to('/invoices/tax-settings'), to('/'))).toBe('/dashboard')
    setup({ token: 't', modules: ['invoices'], permissions: ['invoices-tax-settings:view'] })
    expect(await guard(to('/invoices/tax-settings'), to('/'))).toBeUndefined()
    expect(await guard(to('/invoices'), to('/'))).toBe('/dashboard')
    expect(await guard(to('/invoices/termsheets/t1'), to('/'))).toBe('/dashboard')
  })

  it.each([
    ['/invoices/abc', '/invoices/abc'],
    ['https://evil.com', '/dashboard'],
    ['//evil.com', '/dashboard'],
    ['/\\evil.com', '/dashboard'],
    ['/login', '/dashboard'],
  ])('after login, redirect=%s goes to %s', async (redirect, expected) => {
    route.query = { redirect }
    const wrapper = await mountSuspended(Login, {
      global: { plugins: [setup({ token: null })] },
    })
    const vm = wrapper.vm as any
    vm.form.otp = '123456'
    navigate.mockClear()
    await vm.handleLogin()
    expect(navigate).toHaveBeenCalledWith(expected)
  })
})

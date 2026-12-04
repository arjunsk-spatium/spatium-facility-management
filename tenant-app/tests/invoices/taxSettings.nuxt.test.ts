import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import Page from '../../app/pages/invoices/tax-settings/index.vue'
import { ALL_PERMISSIONS } from './fixtures'

let permissions: string[] = ALL_PERMISSIONS
afterEach(() => { permissions = ALL_PERMISSIONS })

// Mounting whole forms is slow when the full suite runs in parallel
vi.setConfig({ testTimeout: 20000 })

const m = vi.hoisted(() => ({
  listTaxSettings: vi.fn(), listCategories: vi.fn(), createTaxSetting: vi.fn(), updateTaxSetting: vi.fn(), deleteTaxSetting: vi.fn(),
}))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))

const { route } = vi.hoisted(() => ({ route: { path: '/invoices/tax-settings', query: {} as Record<string, any>, meta: {}, params: {} } }))
mockNuxtImport('useRoute', () => () => route)

const setting = (o = {}) => ({ id: 't1', category: 'k1', category_name: 'Cafeteria', billing_channel: 'general', hsn_sac_code: '996331', gst_rate: '5.00', is_default: true, effective_from: '2020-04-01', effective_to: null, ...o })
const pinia = () => createTestingPinia({ createSpy: vi.fn, initialState: { auth: { token: 't', user: {}, modules: ['invoices'], permissions } } })
let mounted: any[] = []
const mountPage = async (query: Record<string, any> = {}) => {
  route.query = query
  const w = await mountSuspended(Page, { global: { plugins: [pinia()] } })
  mounted.push(w)
  await flushPromises()
  return w
}
const valid = { category: 'k1', hsn_sac_code: '996331', gst_rate: '5.00', is_default: true, effective_from: '2026-04-01', effective_to: null }

describe('Tax settings page', () => {
  afterEach(() => {
    mounted.splice(0).forEach(w => w.unmount())
    document.body.innerHTML = ''
  })
  beforeEach(() => {
    vi.resetAllMocks()
    m.listTaxSettings.mockResolvedValue({ count: 1, next: null, previous: null, results: [setting()] })
    m.listCategories.mockResolvedValue([{ id: 'k1', name: 'Cafeteria', billing_channel: 'general' }, { id: 'k2', name: 'Electricity', billing_channel: 'general' }, { id: 'r1', name: 'Rent', billing_channel: 'rent' }])
  })

  it('lists settings and flags categories with no current setting', async () => {
    const w = await mountPage()
    expect(w.text()).toContain('996331')
    expect(w.text()).toContain('Open-ended')
    const strip = w.find('[data-testid="uncovered-categories"]').text()
    expect(strip).toContain('Electricity')
    expect(strip).not.toContain('Cafeteria')
  })

  it('an expired setting does not count as covered', async () => {
    m.listTaxSettings.mockResolvedValue({ count: 1, next: null, results: [setting({ effective_to: '2020-12-31' })] })
    const w = await mountPage()
    expect(w.find('[data-testid="uncovered-categories"]').text()).toContain('Cafeteria')
  })

  it('applies ?category= from the URL', async () => {
    await mountPage({ category: 'k2' })
    expect(m.listTaxSettings).toHaveBeenCalledWith({ category: 'k2', page: 1, page_size: 10 })
  })

  it('creates with string values and refreshes', async () => {
    const vm = (await mountPage()).vm as any
    vm.openCreate(null)
    Object.assign(vm.form, valid)
    m.listTaxSettings.mockClear()
    await vm.save()
    expect(m.createTaxSetting).toHaveBeenCalledWith(valid)
    expect(vm.modalOpen).toBe(false)
    expect(m.listTaxSettings).toHaveBeenCalled()
  })

  it('edits and can clear the end date', async () => {
    const vm = (await mountPage()).vm as any
    vm.openEdit(setting({ effective_to: '2027-03-31' }))
    vm.form.effective_to = null
    await vm.save()
    expect(m.updateTaxSetting).toHaveBeenCalledWith('t1', { ...valid, effective_from: '2020-04-01' })
  })

  it.each([
    ['category', { category: null }], ['hsn_sac_code', { hsn_sac_code: '12' }],
    ['gst_rate', { gst_rate: '100.01' }], ['gst_rate', { gst_rate: '5.123' }],
    ['effective_to', { effective_to: '2026-03-31' }],
  ])('rejects invalid %s', async (field, bad) => {
    const vm = (await mountPage()).vm as any
    vm.openCreate(null)
    Object.assign(vm.form, valid, bad)
    await vm.save()
    expect(Object.keys(vm.errors)).toEqual([field])
    expect(m.createTaxSetting).not.toHaveBeenCalled()
  })

  it('keeps the modal open and shows backend errors', async () => {
    m.createTaxSetting.mockRejectedValue({ statusCode: 400, data: { code: 'TAX_SETTING_OVERLAP', message: 'Overlaps another setting', error: { details: {} } } })
    const vm = (await mountPage()).vm as any
    vm.openCreate(null)
    Object.assign(vm.form, valid)
    await vm.save()
    expect(vm.formError).toBe('Overlaps another setting')
    expect(vm.modalOpen).toBe(true)
  })

  it('a category with only non-default codes is uncovered', async () => {
    m.listTaxSettings.mockResolvedValue({ count: 1, next: null, results: [setting({ is_default: false })] })
    const w = await mountPage()
    expect(w.find('[data-testid="uncovered-categories"]').text()).toContain('Cafeteria')
  })

  it.each([['k1', false], ['k2', true]])('new setting for %s starts with default=%s', async (category, expected) => {
    const vm = (await mountPage()).vm as any
    vm.openCreate(category)
    await flushPromises()
    expect(vm.form.is_default).toBe(expected)
    Object.assign(vm.form, { ...valid, category, is_default: vm.form.is_default })
    await vm.save()
    expect(m.createTaxSetting.mock.calls[0]![0].is_default).toBe(expected)
  })

  it('starts as default when the old default ended before the new dates', async () => {
    m.listTaxSettings.mockResolvedValue({ count: 1, next: null, results: [setting({ effective_to: '2026-03-31' })] })
    const vm = (await mountPage()).vm as any
    vm.openCreate('k1')
    vm.form.effective_from = '2026-03-01'
    await flushPromises()
    expect(vm.form.is_default).toBe(false)
    vm.form.effective_from = '2026-04-01'
    await flushPromises()
    expect(vm.form.is_default).toBe(true)
  })

  it('a touched toggle is not recomputed', async () => {
    const vm = (await mountPage()).vm as any
    vm.openCreate('k2')
    vm.onToggleDefault(false)
    vm.form.effective_from = '2026-04-01'
    await flushPromises()
    expect(vm.form.is_default).toBe(false)
  })

  it('general categories show the toggle', async () => {
    const vm = (await mountPage()).vm as any
    vm.openCreate('k2')
    await flushPromises()
    expect(document.querySelector('[data-testid="default-toggle"]')).not.toBeNull()
  })

  it('rent categories hide the toggle and always send is_default true', async () => {
    const vm = (await mountPage()).vm as any
    vm.openCreate('r1')
    await flushPromises()
    expect(document.querySelector('[data-testid="default-toggle"]')).toBeNull()
    Object.assign(vm.form, valid, { category: 'r1', is_default: false })
    await vm.save()
    expect(m.createTaxSetting.mock.calls[0]![0].is_default).toBe(true)
  })

  it('changes the default: old off first, then new on', async () => {
    const vm = (await mountPage()).vm as any
    await vm.askMakeDefault(setting({ id: 't2', is_default: false }))
    expect(m.listTaxSettings).toHaveBeenLastCalledWith({ category: 'k1', is_default: true, ordering: 'created_at', page: 1, page_size: 100 })
    expect(vm.leavesGap).toBe(false)
    await vm.makeDefault()
    expect(m.updateTaxSetting.mock.calls).toEqual([['t1', { is_default: false }], ['t2', { is_default: true }]])
    expect(vm.promoting).toBeNull()
  })

  it('a failed switch stays open and retries only what is left', async () => {
    m.updateTaxSetting.mockResolvedValueOnce({}).mockRejectedValueOnce({ data: { message: 'Boom' } })
    const vm = (await mountPage()).vm as any
    await vm.askMakeDefault(setting({ id: 't2', is_default: false }))
    await vm.makeDefault()
    expect(vm.promoteError).toContain('Boom')
    expect(vm.promoting).not.toBeNull()
    await vm.makeDefault()
    expect(m.updateTaxSetting.mock.calls.slice(2)).toEqual([['t2', { is_default: true }]])
  })

  it('warns when the new default does not cover the old dates', async () => {
    const vm = (await mountPage()).vm as any
    await vm.askMakeDefault(setting({ id: 't2', is_default: false, effective_from: '2026-04-01' }))
    expect(vm.leavesGap).toBe(true)
  })

  it('deletes', async () => {
    const vm = (await mountPage()).vm as any
    await vm.remove('t1')
    expect(m.deleteTaxSetting).toHaveBeenCalledWith('t1')
  })
})

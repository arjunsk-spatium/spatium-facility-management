import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import Page from '../../app/pages/invoices/rent/new.vue'
import { termsheet } from './termsheetFixtures'
import { ALL_PERMISSIONS, apiError, invoice } from './fixtures'

let permissions: string[] = ALL_PERMISSIONS

const m = vi.hoisted(() => ({
  listTermsheets: vi.fn(), getTermsheet: vi.fn(), previewRentInvoice: vi.fn(), createRentInvoice: vi.fn(),
  getAllCompanies: vi.fn(), getCompanyById: vi.fn(), loadStates: vi.fn(),
}))
const { nav, route } = vi.hoisted(() => ({ nav: vi.fn(), route: { path: '/invoices/rent/new', query: {} as Record<string, any>, params: {}, meta: {} } }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => m }))
vi.mock('../../composables/useIndianStates', () => ({ useIndianStates: () => m }))
mockNuxtImport('useRoute', () => () => route)
mockNuxtImport('navigateTo', () => nav)

const mountPage = async (query = {}) => {
  route.query = query
  const w = await mountSuspended(Page, { global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { modules: ['invoices', 'configure'], permissions } } })] } })
  await flushPromises()
  return w
}
const ready = async (o = {}) => {
  m.getTermsheet.mockResolvedValue(termsheet({ status: 'active', ...o }))
  const w = await mountPage({ termsheet: 't1' })
  const vm = w.vm as any
  vm.form.period = ['2026-05-01', '2026-05-31']
  vm.form.invoice_date = '2026-05-01'
  return { w, vm }
}
const body = { termsheet_id: 't1', period_from: '2026-05-01', period_to: '2026-05-31', include_rent: true, include_parking: true, invoice_date: '2026-05-01' }

describe('rent wizard', () => {
  beforeEach(() => {
  permissions = ALL_PERMISSIONS
    vi.resetAllMocks()
    m.getAllCompanies.mockResolvedValue({ companies: [] })
    m.loadStates.mockResolvedValue([])
    m.listTermsheets.mockResolvedValue({ next: null, results: ['draft', 'active', 'superseded', 'expired'].map(status => termsheet({ id: status, status: status as any })) })
    m.previewRentInvoice.mockResolvedValue(invoice({ id: null, display_number: null, grand_total: '130390.00', source_type: 'rent' }))
    m.createRentInvoice.mockResolvedValue(invoice({ id: 'new1' }))
  })

  it('offers only billable termsheets', async () => {
    const w = await mountPage()
    await (w.vm as any).pickCompany('c1')
    expect((w.vm as any).termsheets.map((t: any) => t.status)).toEqual(['active', 'superseded'])
    expect(w.findAll('[data-testid="termsheet"]')).toHaveLength(2)
  })

  it('previews, creates with the same body and navigates', async () => {
    const { w, vm } = await ready()
    await w.find('[data-testid="preview"]').trigger('click')
    await flushPromises()
    expect(m.previewRentInvoice).toHaveBeenCalledWith(body)
    expect(w.text()).toContain('₹1,30,390.00')
    await w.find('[data-testid="create"]').trigger('click')
    await flushPromises()
    expect(m.createRentInvoice).toHaveBeenCalledWith(body)
    expect(nav).toHaveBeenCalledWith('/invoices/new1')
    expect(vm.step).toBe(2)
  })

  it('an input change clears the preview', async () => {
    const { vm } = await ready()
    await vm.runPreview()
    expect(vm.preview).not.toBeNull()
    vm.form.notes = 'x'
    expect(vm.preview).toBeNull()
    expect(vm.step).toBe(1)
    await vm.create()
    expect(m.createRentInvoice).not.toHaveBeenCalled()
  })

  it('ignores a preview that finishes after an input change', async () => {
    let done: any
    m.previewRentInvoice.mockReturnValue(new Promise((r) => { done = r }))
    const { vm } = await ready()
    const p = vm.runPreview()
    vm.form.include_parking = false
    done(invoice())
    await p
    expect(vm.preview).toBeNull()
    expect(vm.step).toBe(1)
  })

  it('a double-billed period lists the conflicts and stays on step 2', async () => {
    m.previewRentInvoice.mockRejectedValue(apiError('RENT_PERIOD_ALREADY_BILLED', 'Already billed', { details: { conflicts: [{ invoice_id: 'old', invoice_number: 'NXS/26-27/00001', status: 'submitted', charge_types: ['rent', 'parking_4w'] }] } }))
    const { w, vm } = await ready()
    await vm.runPreview()
    await flushPromises()
    expect(vm.step).toBe(1)
    expect(w.find('a[href="/invoices/old"]').text()).toBe('NXS/26-27/00001')
  })

  it('needs a period and at least one charge; no slots means no parking', async () => {
    const { vm } = await ready({ four_wheeler_slots: 0 })
    Object.assign(vm.form, { period: null, include_rent: false, include_parking: true })
    await vm.runPreview()
    expect(Object.keys(vm.errors)).toEqual(['period', 'charges'])
    expect(m.previewRentInvoice).not.toHaveBeenCalled()
  })

  it('a draft termsheet link cannot be billed', async () => {
    m.getTermsheet.mockResolvedValue(termsheet({ status: 'draft' }))
    const w = await mountPage({ termsheet: 't1' })
    expect((w.vm as any).step).toBe(0)
    expect(w.text()).toContain("can't be billed")
  })
})

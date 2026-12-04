import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import ListPage from '../../app/pages/invoices/index.vue'
import DetailPage from '../../app/pages/invoices/[id].vue'
import RentDraftEditModal from '../../components/invoices/RentDraftEditModal.vue'
import { ALL_PERMISSIONS, apiError, invoice } from './fixtures'

let permissions: string[] = ALL_PERMISSIONS

const m = vi.hoisted(() => ({
  listInvoices: vi.fn(), getInvoiceCounts: vi.fn(), getInvoice: vi.fn(), updateDraft: vi.fn(), deleteDraft: vi.fn(), regenerateRentDraft: vi.fn(),
  getAllCompanies: vi.fn(), getCompanyById: vi.fn(), loadStates: vi.fn(), openPdf: vi.fn(), downloadPdf: vi.fn(),
}))
const { nav, route } = vi.hoisted(() => ({ nav: vi.fn(), route: { path: '/invoices', query: {} as Record<string, any>, params: { id: 'i1' }, meta: {} } }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => m }))
vi.mock('../../composables/useIndianStates', () => ({ useIndianStates: () => m }))
vi.mock('../../composables/usePdfDownload', () => ({ usePdfDownload: () => m }))
mockNuxtImport('useRoute', () => () => route)
mockNuxtImport('navigateTo', () => nav)

const mount = async (c: any, query = {}) => {
  route.query = query
  const w = await mountSuspended(c, { global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { modules: ['invoices', 'configure'], permissions } } })] } })
  await flushPromises()
  return w
}
beforeEach(() => {
  permissions = ALL_PERMISSIONS
  vi.restoreAllMocks()
  vi.resetAllMocks()
  m.getAllCompanies.mockResolvedValue({ companies: [] })
  m.loadStates.mockResolvedValue([])
  m.listInvoices.mockResolvedValue({ count: 2, next: null, results: [invoice(), invoice({ id: 'i2', status: 'submitted', display_number: 'NXS/26-27/00001' })] })
  m.getInvoice.mockResolvedValue(invoice())
})

describe('invoice list', () => {
  it('links rows; drafts can be deleted, others have a PDF', async () => {
    const w = await mount(ListPage)
    expect(m.listInvoices.mock.calls[0]![0]).toMatchObject({ ordering: '-invoice_date,-created_at', page: 1, page_size: 10 })
    expect(w.find('a[href="/invoices/i2"]').text()).toBe('NXS/26-27/00001')
    const buttons = w.findAll('button').map(b => b.text())
    expect(buttons.filter(t => t === 'Delete')).toHaveLength(1)
    expect(buttons.filter(t => t === 'PDF')).toHaveLength(1)
  })

  it('reads filters from the URL and ignores bad values', async () => {
    await mount(ListPage, { status: 'draft', source_type: 'bogus', date_from: '2026-04-01', search: 'acme', ordering: 'evil', page: '3', page_size: '7' })
    expect(m.listInvoices).toHaveBeenCalledWith({
      status: 'draft', source_type: undefined, company: undefined, date_from: '2026-04-01', date_to: undefined,
      search: 'acme', ordering: '-invoice_date,-created_at', page: 3, page_size: 10, waiting_for_approval: false,
    })
  })

  it('writes filters to the URL and restarts paging', async () => {
    const w = await mount(ListPage, { status: 'draft', page: '3' })
    const replace = vi.spyOn((w.vm as any).$router, 'replace').mockResolvedValue(undefined)
    ;(w.vm as any).setQuery({ company: 'c1' })
    expect(replace).toHaveBeenCalledWith({ query: { status: 'draft', page: undefined, company: 'c1' } })
    ;(w.vm as any).onTableChange({ current: 3, pageSize: 10 }, {}, { order: 'ascend', columnKey: 'grand_total' })
    expect(replace).toHaveBeenLastCalledWith({ query: { status: 'draft', page: undefined, ordering: 'grand_total', page_size: undefined } })
    ;(w.vm as any).onTableChange({ current: 2, pageSize: 10 }, {}, { order: 'descend', columnKey: 'invoice_date' })
    expect(replace).toHaveBeenLastCalledWith({ query: { status: 'draft', page: '2', ordering: '-invoice_date', page_size: undefined } })
  })

  const counts = { all: 9, draft: 3, waiting_for_approval: 2, submitted: 3, cancelled: 1, needs_my_approval: 1 }

  it('has a tab for what waits for approval', async () => {
    m.getInvoiceCounts.mockResolvedValue(counts)
    const w = await mount(ListPage, { tab: 'waiting', status: 'submitted', payment_status: 'paid' })
    expect(m.listInvoices.mock.calls[0]![0]).toMatchObject({ waiting_for_approval: true, status: undefined, payment_status: undefined, needs_my_approval: undefined })
    expect(w.find('[data-testid="tab-waiting"]').text()).toContain('2')
    expect(w.find('[data-testid="tab-draft"]').text()).toContain('(3)')
    expect(w.find('[data-testid="approval-scope"]').text()).toContain('Needs my approval (1)')
    const replace = vi.spyOn((w.vm as any).$router, 'replace').mockResolvedValue(undefined)
    ;(w.vm as any).openTab('cancelled')
    expect(replace.mock.calls[0]![0]).toMatchObject({ query: { tab: undefined, status: 'cancelled', payment_status: undefined } })
    ;(w.vm as any).openTab('waiting')
    expect(replace.mock.calls[1]![0]).toMatchObject({ query: { tab: 'waiting', status: undefined } })
  })

  it('filters what needs my approval, for approvers only', async () => {
    await mount(ListPage, { tab: 'waiting', mine: '1' })
    expect(m.listInvoices.mock.calls[0]![0]).toMatchObject({ needs_my_approval: true })
    m.listInvoices.mockClear()
    permissions = ['invoices-list:view']
    const w = await mount(ListPage, { tab: 'waiting', mine: '1' })
    expect(m.listInvoices.mock.calls[0]![0].needs_my_approval).toBeUndefined()
    expect(w.find('[data-testid="approval-scope"]').exists()).toBe(false)
  })

  it('tab numbers follow the type, client, date and search filters', async () => {
    m.getInvoiceCounts.mockResolvedValue(counts)
    await mount(ListPage, { source_type: 'rent', status: 'draft', company: 'c1', date_from: '2026-11-01', search: 'INV', payment_status: 'paid' })
    expect(m.getInvoiceCounts).toHaveBeenLastCalledWith({ source_type: 'rent', company: 'c1', date_from: '2026-11-01', date_to: undefined, search: 'INV' })
  })

  it('View on All Invoices shows every type above the tabs; an old ?source_type= link selects it', async () => {
    permissions = ['invoices-list:view']
    const w = await mount(ListPage, { source_type: 'rent' })
    const sw = w.find('[data-testid="type-switch"]')
    expect(sw.findAll('.ant-segmented-item').map(i => i.text())).toEqual(['All types', 'Rent', 'Consumption', 'Recurring'])
    expect(sw.find('.ant-segmented-item-selected').text()).toBe('Rent')
    expect(m.listInvoices.mock.calls[0]![0]).toMatchObject({ source_type: 'rent' })
    const replace = vi.spyOn((w.vm as any).$router, 'replace').mockResolvedValue(undefined)
    ;(w.vm as any).setQuery({ source_type: undefined })
    expect(replace.mock.calls[0]![0]).toMatchObject({ query: { source_type: undefined } })
  })

  it('works without the tab numbers', async () => {
    m.getInvoiceCounts.mockRejectedValue(apiError('X', 'no'))
    expect((await mount(ListPage)).find('[data-testid="tab-all"]').text()).toBe('All')
  })

  it('points a new tenant at the setup checklist', async () => {
    m.listInvoices.mockResolvedValue({ count: 0, next: null, results: [] })
    expect((await mount(ListPage)).find('[data-testid="no-invoices"]').exists()).toBe(true)
    expect((await mount(ListPage, { status: 'draft' })).find('[data-testid="no-invoices"]').exists()).toBe(false)
  })
})

describe('invoice detail', () => {
  it('draft actions; regenerate is rent only', async () => {
    let w = await mount(DetailPage)
    expect(w.find('[data-testid="edit"]').exists()).toBe(true)
    expect(w.find('[data-testid="regenerate"]').exists()).toBe(false)
    m.getInvoice.mockResolvedValue(invoice({ source_type: 'rent' }))
    w = await mount(DetailPage)
    expect(w.find('[data-testid="regenerate"]').exists()).toBe(true)
  })

  it.each(['submitted', 'cancelled'] as const)('%s has no draft actions', async (status) => {
    m.getInvoice.mockResolvedValue(invoice({ status }))
    expect((await mount(DetailPage)).find('[data-testid="draft-actions"]').exists()).toBe(false)
  })

  it('regenerate and save render the response', async () => {
    m.getInvoice.mockResolvedValue(invoice({ source_type: 'rent' }))
    m.regenerateRentDraft.mockResolvedValue(invoice({ source_type: 'rent', grand_total: '999.00' }))
    const w = await mount(DetailPage)
    await (w.vm as any).regenerate()
    expect(w.text()).toContain('₹999.00')
  })

  it('reloads when someone else changed the status', async () => {
    m.deleteDraft.mockRejectedValue(apiError('INVOICE_NOT_EDITABLE', 'Submitted already'))
    const w = await mount(DetailPage)
    m.getInvoice.mockResolvedValue(invoice({ status: 'submitted' }))
    await (w.vm as any).remove()
    await flushPromises()
    expect(m.getInvoice).toHaveBeenCalledTimes(2)
    expect(w.find('[data-testid="draft-actions"]').exists()).toBe(false)
    expect(nav).not.toHaveBeenCalled()
  })

  it('deletes and returns to the list; previews the PDF', async () => {
    const w = await mount(DetailPage)
    await w.find('[data-testid="preview-pdf"]').trigger('click')
    expect(m.openPdf).toHaveBeenCalledWith('i1', true)
    await (w.vm as any).remove()
    expect(nav).toHaveBeenCalledWith('/invoices')
  })

  it('explains a missing invoice', async () => {
    m.getInvoice.mockRejectedValue({ statusCode: 404, data: {} })
    expect((await mount(DetailPage)).text()).toContain('was not found')
  })
})

describe('RentDraftEditModal', () => {
  const open = async (o = {}) => {
    const w = await mountSuspended(RentDraftEditModal, { props: { open: false, invoice: invoice({ source_type: 'rent', ...o }) } })
    await w.setProps({ open: true })
    return w
  }
  it('sends only changed keys', async () => {
    m.updateDraft.mockResolvedValue(invoice())
    const w = await open()
    ;(w.vm as any).form.invoice_date = '2026-08-01'
    await (w.vm as any).save()
    expect(m.updateDraft).toHaveBeenCalledWith('i1', { invoice_date: '2026-08-01' })
    expect(w.emitted('saved')).toHaveLength(1)
  })
  it('clears an override with null and does nothing when unchanged', async () => {
    m.updateDraft.mockResolvedValue(invoice())
    const w = await open({ place_of_supply_overridden: true })
    await (w.vm as any).save()
    expect(m.updateDraft).not.toHaveBeenCalled()
    ;(w.vm as any).form.place_of_supply_state = null
    await (w.vm as any).save()
    expect(m.updateDraft).toHaveBeenCalledWith('i1', { place_of_supply_state: null })
  })
})

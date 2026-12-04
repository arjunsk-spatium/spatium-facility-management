import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'
import GeneralLinesEditor from '../../components/invoices/GeneralLinesEditor.vue'
import GeneralInvoiceForm from '../../components/invoices/GeneralInvoiceForm.vue'
import { emptyLine } from '../../composables/useGeneralInvoiceForm'
import { apiError, invoice } from './fixtures'

// Mounting whole forms is slow when the full suite runs in parallel
vi.setConfig({ testTimeout: 20000 })

const m = vi.hoisted(() => ({
  listCategories: vi.fn(), listTaxSettings: vi.fn(), listBankAccounts: vi.fn(), createConsumptionInvoice: vi.fn(), updateDraft: vi.fn(),
  getAllCompanies: vi.fn(), getCompanyById: vi.fn(), getCompanyFacilities: vi.fn(), loadStates: vi.fn(),
}))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => m }))
vi.mock('../../composables/useIndianStates', () => ({ useIndianStates: () => m }))

beforeEach(() => {
  vi.resetAllMocks()
  m.listCategories.mockResolvedValue([])
  m.listBankAccounts.mockResolvedValue([])
  m.listTaxSettings.mockResolvedValue({ results: [], next: null })
  m.getAllCompanies.mockResolvedValue({ companies: [] })
  m.getCompanyFacilities.mockResolvedValue([])
  m.loadStates.mockResolvedValue([])
})

describe('GeneralLinesEditor', () => {
  it('adds and removes lines, keeping at least one', async () => {
    const lines = reactive([emptyLine()])
    const w = await mountSuspended(GeneralLinesEditor, { props: { lines, date: '2026-06-30' } })
    expect(w.find('[data-testid="remove-line"]').attributes('disabled')).toBeDefined()
    await w.find('[data-testid="add-line"]').trigger('click')
    expect(lines).toHaveLength(2)
    const second = lines[1]!.key
    await w.find('[data-testid="remove-line"]').trigger('click')
    expect(lines.map(l => l.key)).toEqual([second])
  })
  it('estimates the amount and shows row errors', async () => {
    const w = await mountSuspended(GeneralLinesEditor, { props: { lines: [{ ...emptyLine(), quantity: '2.5', unit_price: '33.33' }], date: null, errors: [{ item: 'Row problem' }] } })
    expect(w.find('[data-testid="estimate"]').text()).toBe('₹83.33')
    expect(w.text()).toContain('Row problem')
  })
})

describe('GeneralInvoiceForm', () => {
  const mount = async (props = {}) => { const w = await mountSuspended(GeneralInvoiceForm, { props }); await flushPromises(); return w }
  const submit = async (w: any) => { await w.find('[data-testid="save-general"]').trigger('click'); await flushPromises() }

  it('does not send an invalid form', async () => {
    const w = await mount()
    await submit(w)
    expect(m.createConsumptionInvoice).not.toHaveBeenCalled()
    expect(w.text()).toContain('Select a client')
  })
  it('creates and emits the saved draft', async () => {
    m.createConsumptionInvoice.mockResolvedValue(invoice())
    const w = await mount()
    const f = (w.vm as any).form
    f.company = 'c1'
    Object.assign(f.lines[0], { category: 'k1', item: 'Lunch', quantity: '2', unit_price: '9.50' })
    await submit(w)
    expect(m.createConsumptionInvoice.mock.calls[0]![0].lines).toEqual([{ category_id: 'k1', hsn_sac_code: '', item: 'Lunch', description: '', quantity: '2', unit_price: '9.50' }])
    expect(w.emitted('saved')).toHaveLength(1)
  })
  it('saving without changes sends nothing', async () => {
    const w = await mount({ invoice: invoice() })
    await submit(w)
    expect(m.updateDraft).not.toHaveBeenCalled()
    expect(w.emitted('cancel')).toHaveLength(1)
  })
  it('changing the client resets the facility', async () => {
    const w = await mount({ invoice: invoice() })
    ;(w.vm as any).setCompany('c2')
    await submit(w)
    expect(m.updateDraft).toHaveBeenCalledWith('i1', { company_id: 'c2', facility_id: null })
  })
  it('a status change elsewhere is reported as stale', async () => {
    m.updateDraft.mockRejectedValue(apiError('INVOICE_NOT_EDITABLE', 'Submitted'))
    const w = await mount({ invoice: invoice() })
    ;(w.vm as any).form.notes = 'x'
    await submit(w)
    expect((w.emitted('stale')![0]![0] as any).code).toBe('INVOICE_NOT_EDITABLE')
  })
})

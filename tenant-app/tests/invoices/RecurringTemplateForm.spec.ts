import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import RecurringTemplateForm from '../../components/invoices/RecurringTemplateForm.vue'
import HsnCodeSelect from '../../components/invoices/HsnCodeSelect.vue'
import CompanySelect from '../../components/invoices/CompanySelect.vue'
import CategorySelect from '../../components/invoices/CategorySelect.vue'
import { apiError, template } from './fixtures'

// Mounting whole forms is slow when the full suite runs in parallel
vi.setConfig({ testTimeout: 20000 })

const m = vi.hoisted(() => ({
  listCategories: vi.fn(), listTaxSettings: vi.fn(), listBankAccounts: vi.fn(), createTemplate: vi.fn(), updateTemplate: vi.fn(),
  getAllCompanies: vi.fn(), getCompanyById: vi.fn(), getCompanyFacilities: vi.fn(), loadStates: vi.fn(),
}))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => m }))
vi.mock('../../composables/useIndianStates', () => ({ useIndianStates: () => m }))

let w: any
const mount = async (t?: any) => {
  w = await mountSuspended(RecurringTemplateForm, { props: t ? { template: t } : {} })
  await flushPromises()
  return w
}
beforeEach(() => {
  vi.resetAllMocks()
  m.listCategories.mockResolvedValue([])
  m.listBankAccounts.mockResolvedValue([])
  m.listTaxSettings.mockResolvedValue({ results: [], next: null })
  m.getAllCompanies.mockResolvedValue({ companies: [] })
  m.getCompanyFacilities.mockResolvedValue([])
  m.loadStates.mockResolvedValue([])
})
afterEach(() => { w?.unmount(); document.body.innerHTML = '' })

describe('RecurringTemplateForm', () => {
  it('edits everything before the first draft', async () => {
    await mount(template())
    expect(w.findComponent(CompanySelect).props('disabled')).toBe(false)
    expect(w.findAll('.ant-picker-disabled')).toHaveLength(0)
  })

  it('locks the series fields after it, but not the end date', async () => {
    await mount(template({ generated_count: 1, next_sequence_index: 1 }))
    expect(w.findComponent(CompanySelect).props('disabled')).toBe(true)
    expect(w.findComponent(CategorySelect).props('disabled')).toBe(true)
    expect(w.findAll('.ant-radio-input').every((r: any) => r.attributes('disabled') !== undefined)).toBe(true)
    expect(w.findAll('.ant-picker-disabled')).toHaveLength(2)
  })

  it('uses one category for all lines, with codes for the next date', async () => {
    await mount(template({ generated_count: 1, next_sequence_index: 1, next_generation_date: '2026-07-01' }))
    expect(w.findAllComponents(CategorySelect)).toHaveLength(1)
    expect(w.findComponent(HsnCodeSelect).props()).toMatchObject({ category: 'k1', date: '2026-07-01' })
  })

  it('uses codes for the first date before any draft', async () => {
    await mount(template())
    expect(w.findComponent(HsnCodeSelect).props('date')).toBe('2026-04-01')
  })

  it('creates, and previews the runs', async () => {
    m.createTemplate.mockResolvedValue(template())
    await mount()
    expect(w.find('[data-testid="schedule-preview"]').exists()).toBe(false)
    const { form } = w.vm
    Object.assign(form, { name: ' Cafeteria ', company: 'c1', category: 'k1', recurrences_per_year: 4, start_date: '2026-04-01', end_date: '2027-03-31' })
    Object.assign(form.lines[0], { item: 'Lunch', unit_price: '100' })
    await flushPromises()
    expect(form.first_generation_date).toBe('2026-04-01')
    expect(w.find('[data-testid="schedule-preview"]').findAll('tbody tr.ant-table-row')).toHaveLength(4)
    await w.find('[data-testid="save-template"]').trigger('click')
    await flushPromises()
    expect(m.createTemplate.mock.calls[0]![0]).toMatchObject({ name: 'Cafeteria', recurrences_per_year: 4, lines: [{ item: 'Lunch', quantity: '1', unit_price: '100' }] })
    expect(w.emitted('saved')).toHaveLength(1)
  })

  it('does not call the API when invalid', async () => {
    await mount()
    await w.vm.save()
    await flushPromises()
    expect(m.createTemplate).not.toHaveBeenCalled()
    expect(w.text()).toContain('Select a client')
  })

  it('restores locked values when a draft was generated meanwhile', async () => {
    m.updateTemplate.mockRejectedValueOnce(apiError('TEMPLATE_FIELD_LOCKED', 'Locked', { details: { fields: ['company', 'start_date'] } }))
    await mount(template())
    w.vm.form.name = 'New name'
    w.vm.form.start_date = '2026-05-01'
    w.vm.form.first_generation_date = '2026-05-01'
    w.vm.setCompany('c2')
    await w.vm.save()
    await flushPromises()
    expect(w.find('[data-testid="invoice-error"]').text()).toContain('Locked')
    expect(w.findComponent(CompanySelect).props('disabled')).toBe(true)
    m.updateTemplate.mockResolvedValue(template())
    await w.vm.save()
    expect(m.updateTemplate).toHaveBeenLastCalledWith('t1', { name: 'New name' })
  })

  it('brings the line codes back with a locked category', async () => {
    m.updateTemplate.mockRejectedValueOnce(apiError('TEMPLATE_FIELD_LOCKED', 'Locked', { details: { fields: ['category'] } }))
    const t = template()
    t.lines[0]!.hsn_sac_code = '996331'
    await mount(t)
    w.vm.form.category = 'k2'
    await flushPromises()
    expect(w.vm.form.lines[0].hsn_sac_code).toBe('')
    await w.vm.save()
    await flushPromises()
    expect(w.vm.form).toMatchObject({ category: 'k1', lines: [{ hsn_sac_code: '996331' }] })
  })
})

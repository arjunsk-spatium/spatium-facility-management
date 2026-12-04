import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import StateSelect from '../../components/invoices/StateSelect.vue'
import CompanySelect from '../../components/invoices/CompanySelect.vue'
import CategorySelect from '../../components/invoices/CategorySelect.vue'
import BankAccountSelect from '../../components/invoices/BankAccountSelect.vue'
import InvoiceStatusTag from '../../components/invoices/InvoiceStatusTag.vue'
import InvoiceSourceTag from '../../components/invoices/InvoiceSourceTag.vue'
import MoneyText from '../../components/invoices/MoneyText.vue'

const m = vi.hoisted(() => ({
  getCountries: vi.fn(), getStatesByCountry: vi.fn(), getAllCompanies: vi.fn(), getCompanyById: vi.fn(),
  listCategories: vi.fn(), listBankAccounts: vi.fn(),
}))
vi.mock('../../composables/locationService', () => ({ useLocationService: () => m }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => m }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))

const opts = (w: any) => w.findComponent({ name: 'ASelect' }).props('options')

describe('invoice shared components', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    m.getCountries.mockResolvedValue([{ id: 'us', iso2: 'US' }, { id: 'in', iso2: 'IN' }])
    m.getStatesByCountry.mockResolvedValue([{ id: 's1', name: 'Karnataka', state_code: '29' }])
    m.getAllCompanies.mockResolvedValue({ companies: [{ id: 'c1', name: 'Acme' }] })
    m.getCompanyById.mockResolvedValue({ id: 'c9', name: 'Far Co' })
    m.listCategories.mockResolvedValue({ results: [{ id: 'k1', name: 'Cafeteria' }] })
    m.listBankAccounts.mockResolvedValue([{ id: 'b1', bank_name: 'HDFC', account_number: '123456785678', is_default_for_invoice: true }])
  })

  it('StateSelect loads Indian states once and emits', async () => {
    const w = await mountSuspended(StateSelect)
    await mountSuspended(StateSelect)
    await flushPromises()
    expect(m.getStatesByCountry.mock.calls).toEqual([['in']])
    expect(opts(w)).toEqual([{ value: 's1', label: 'Karnataka (29)' }])
    w.findComponent({ name: 'ASelect' }).vm.$emit('change', undefined)
    expect(w.emitted('update:modelValue')![0]).toEqual([null])
  })

  it('CompanySelect resolves a preselected client outside the first page', async () => {
    const w = await mountSuspended(CompanySelect, { props: { modelValue: 'c9' } })
    await flushPromises()
    expect(opts(w)).toEqual([{ value: 'c9', label: 'Far Co' }, { value: 'c1', label: 'Acme' }])
  })

  it('CategorySelect passes the channel', async () => {
    const w = await mountSuspended(CategorySelect, { props: { channel: 'general' } })
    await flushPromises()
    expect(m.listCategories).toHaveBeenCalledWith('general')
    expect(opts(w)).toEqual([{ value: 'k1', label: 'Cafeteria' }])
  })

  it('BankAccountSelect never shows the full account number', async () => {
    const w = await mountSuspended(BankAccountSelect)
    await flushPromises()
    expect(opts(w)).toEqual([{ value: 'b1', label: 'HDFC · XXXX5678 (default)' }])
  })

  it('tags and money render', async () => {
    expect((await mountSuspended(InvoiceStatusTag, { props: { status: 'submitted' } })).text()).toBe('Submitted')
    expect((await mountSuspended(InvoiceSourceTag, { props: { source: 'recurring', auto: true } })).text()).toContain('Auto')
    expect((await mountSuspended(MoneyText, { props: { value: '105000.00' } })).text()).toBe('₹1,05,000.00')
  })
})

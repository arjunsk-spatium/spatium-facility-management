import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import InvoicingTab from './InvoicingTab.vue'

const m = vi.hoisted(() => ({
  getTenantPII: vi.fn(), updateTenantPII: vi.fn(), listBankAccounts: vi.fn(), listCategories: vi.fn(),
  getCurrentTenantId: () => 't', getTenantConfig: vi.fn(), updateTenantConfig: vi.fn(),
  createBankAccount: vi.fn(), updateBankAccount: vi.fn(), deleteBankAccount: vi.fn(),
}))
vi.mock('../../composables/tenantService', () => ({ useTenantService: () => m }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))
vi.mock('../../composables/useIndianStates', () => ({ useIndianStates: () => ({ loadStates: async () => [] }) }))

const GSTIN = '29ABCDE1234F1ZH'
const bank = (o = {}) => ({ id: 'b1', custom_title: 'Main', bank_name: 'HDFC', account_name: 'Nex', account_number: '123456785678', ifsc_code: 'HDFC0000123', branch: 'K', is_default_for_invoice: true, ...o })
const all = { canCreate: true, canUpdate: true, canDelete: true }
const mountTab = async (props: any = all) => {
  const w = await mountSuspended(InvoicingTab, { props })
  await flushPromises()
  return { w, vm: w.vm as any }
}

describe('InvoicingTab', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    m.getTenantPII.mockResolvedValue({ gstin: GSTIN, address: 'HQ', state: 's1' })
    m.getTenantConfig.mockResolvedValue({ invoice_prefix: 'NXS', invoice_payment_terms_days: 15 })
    m.listBankAccounts.mockResolvedValue([bank(), bank({ id: 'b2', bank_name: 'ICICI', is_default_for_invoice: false })])
  })

  it('handles an unconfigured tenant (PII and config null)', async () => {
    m.getTenantPII.mockResolvedValue(null)
    m.getTenantConfig.mockResolvedValue(null)
    m.listBankAccounts.mockResolvedValue([])
    const { vm } = await mountTab()
    expect(vm.checklist.map((c: any) => c.done)).toEqual([false, false, false, false])
    vm.pii.gstin = GSTIN
    vm.pii.state = 's1'
    await vm.savePii()
    expect(m.updateTenantPII).toHaveBeenCalledWith({ gstin: GSTIN, state: 's1' })
    expect(vm.checklist[0].done && vm.checklist[1].done).toBe(true)
  })

  it('checklist reflects saved values and account numbers are masked', async () => {
    const { w, vm } = await mountTab()
    expect(vm.checklist.every((c: any) => c.done)).toBe(true)
    expect(w.text()).toContain('XXXX5678')
    expect(w.html()).not.toContain('123456785678')
  })

  it('upper-cases the prefix, caps it at 4 and sends only changes', async () => {
    const { w, vm } = await mountTab()
    const input = w.find('[data-testid="invoice-prefix"]')
    expect(input.attributes('maxlength')).toBe('4')
    await input.setValue('ab1')
    expect(w.text()).toContain('AB1/26-27/00001')
    await vm.saveConfig()
    expect(m.updateTenantConfig).toHaveBeenCalledWith('t', { invoice_prefix: 'AB1' })
  })

  it.each(['', 'A-B', 'ABCDE'])('rejects prefix "%s"', async (prefix) => {
    const { vm } = await mountTab()
    vm.config.invoice_prefix = prefix
    await vm.saveConfig()
    expect(vm.configErrors.invoice_prefix).toBeTruthy()
    expect(m.updateTenantConfig).not.toHaveBeenCalled()
  })

  it.each(['BAD', ''])('rejects GSTIN "%s"', async (gstin) => {
    const { vm } = await mountTab()
    vm.pii.gstin = gstin
    await vm.savePii()
    expect(vm.piiErrors.gstin).toBeTruthy()
    expect(m.updateTenantPII).not.toHaveBeenCalled()
  })

  it('setting a default refetches the accounts', async () => {
    const { vm } = await mountTab()
    m.listBankAccounts.mockClear()
    await vm.setDefault('b2')
    expect(m.updateBankAccount).toHaveBeenCalledWith('b2', { is_default_for_invoice: true })
    expect(m.listBankAccounts).toHaveBeenCalledTimes(1)
  })

  it('creates an account, and requires the account number', async () => {
    const { vm } = await mountTab()
    vm.openBank()
    Object.assign(vm.bank, { bank_name: 'SBI', account_name: 'Nex', ifsc_code: 'sbin0000001' })
    await vm.saveBank()
    expect(vm.bankErrors).toEqual({ account_number: 'Account number is required' })
    vm.bank.account_number = '999'
    await vm.saveBank()
    expect(m.createBankAccount).toHaveBeenCalledWith(expect.objectContaining({ account_number: '999', ifsc_code: 'SBIN0000001' }))
  })

  it('editing with a blank account number keeps the stored one', async () => {
    const { vm } = await mountTab()
    vm.openBank(bank())
    expect(vm.bank.account_number).toBe('')
    await vm.saveBank()
    const [id, body] = m.updateBankAccount.mock.calls[0]!
    expect(id).toBe('b1')
    expect(body).not.toHaveProperty('account_number')
  })

  it('a failed load shows an error instead of an empty form', async () => {
    m.getTenantPII.mockRejectedValue({ data: { message: 'No access' } })
    const { w } = await mountTab()
    expect(w.text()).toContain('No access')
    expect(w.find('[data-testid="save-seller"]').exists()).toBe(false)
  })

  it('is read-only without Configure permissions', async () => {
    const { w } = await mountTab({})
    for (const id of ['save-seller', 'save-config', 'add-bank']) expect(w.find(`[data-testid="${id}"]`).exists()).toBe(false)
  })
})

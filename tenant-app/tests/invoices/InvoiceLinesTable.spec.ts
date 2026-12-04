import { describe, it, expect, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import InvoiceLinesTable from '../../components/invoices/InvoiceLinesTable.vue'
import InvoiceTotals from '../../components/invoices/InvoiceTotals.vue'
import InvoiceErrorAlert from '../../components/invoices/InvoiceErrorAlert.vue'
import { toInvoiceError } from '../../composables/useInvoiceErrors'
import { createTestingPinia } from '@pinia/testing'
import { ALL_PERMISSIONS, apiError, invoice, line } from './fixtures'

describe('InvoiceLinesTable', () => {
  it('intra-state shows CGST and SGST', async () => {
    const w = await mountSuspended(InvoiceLinesTable, { props: { lines: [line()], isIntraState: true } })
    expect(w.text()).toContain('CGST')
    expect(w.text()).toContain('SGST')
    expect(w.text()).not.toContain('IGST')
    expect(w.text()).toContain('2.5%')
    expect(w.text()).toContain('1250')
    expect(w.text()).not.toContain('1250.000')
  })
  it('inter-state shows IGST, with a rate per line', async () => {
    const w = await mountSuspended(InvoiceLinesTable, { props: { isIntraState: false, lines: [line({ igst_rate: '5.00' }), line({ line_no: 2, igst_rate: '18.00' })] } })
    expect(w.text()).toContain('IGST')
    expect(w.text()).not.toContain('CGST')
    expect(w.text()).toContain('5%')
    expect(w.text()).toContain('18%')
  })
  it('rent lines show days billed', async () => {
    const w = await mountSuspended(InvoiceLinesTable, { props: { isIntraState: true, lines: [line({ period_from: '2026-05-01', period_to: '2026-05-15', days_billed: 15, days_in_month: 31 })] } })
    expect(w.text()).toContain('15/31 days')
  })
})

describe('InvoiceTotals', () => {
  it('signs the round-off and follows the tax type', async () => {
    const w = await mountSuspended(InvoiceTotals, { props: { invoice: invoice() } })
    expect(w.text()).toContain('+₹0.24')
    expect(w.text()).toContain('Rupees Twelve Thousand')
    await w.setProps({ invoice: invoice({ is_intra_state: false, round_off: '-0.40' }) })
    expect(w.text()).toContain('-₹0.40')
    expect(w.text()).not.toContain('CGST')
  })
})

describe('InvoiceErrorAlert', () => {
  const links = async (code: string, details: any, props: any = {}, permissions = ALL_PERMISSIONS) => {
    const w = await mountSuspended(InvoiceErrorAlert, { props: { error: toInvoiceError(apiError(code, 'm', { details })), ...props }, global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { permissions } } })] } })
    return w.findAll('a').map(a => a.attributes('href'))
  }
  it.each([
    ['TAX_SETTING_MISSING', { category_id: 'k1' }, {}, '/invoices/tax-settings?category=k1'],
    ['SELLER_STATE_MISSING', {}, {}, '/configure?tab=invoicing'],
    ['POS_MISSING', {}, { rent: true, facilityId: 'f1' }, '/facilities/f1/edit'],
    ['POS_MISSING', {}, { companyId: 'c1' }, '/companies/c1/edit'],
    ['RENT_PERIOD_ALREADY_BILLED', { conflicts: [{ invoice_id: 'x1', invoice_number: 'N1', status: 'draft', charge_types: ['rent'] }] }, {}, '/invoices/x1'],
  ])('%s links to the fix', async (code, details, props, href) => {
    expect(await links(code, details, props)).toEqual([href])
  })
  it('no tax settings link without its View', async () => {
    expect(await links('TAX_SETTING_MISSING', { category_id: 'k1' }, {}, ['invoices-list:view'])).toEqual([])
  })
})

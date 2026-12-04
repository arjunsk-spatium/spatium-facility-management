import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { message } from 'ant-design-vue'
import DetailPage from '../../app/pages/invoices/[id].vue'
import CancelInvoiceModal from '../../components/invoices/CancelInvoiceModal.vue'
import { ALL_PERMISSIONS, apiError, invoice, paymentData } from './fixtures'

let permissions: string[] = ALL_PERMISSIONS

const m = vi.hoisted(() => ({
  getInvoice: vi.fn(), submitInvoice: vi.fn(), cancelInvoice: vi.fn(), openPdf: vi.fn(), downloadPdf: vi.fn(),
  listHistory: vi.fn(), getPayments: vi.fn(),
}))
const { route } = vi.hoisted(() => ({ route: { path: '/invoices/i1', query: {}, params: { id: 'i1' }, meta: {} } }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))
vi.mock('../../composables/usePdfDownload', async (orig) => ({ ...(await orig<any>()), usePdfDownload: () => m }))
mockNuxtImport('useRoute', () => () => route)

const NUMBER = 'NXS/26-27/00001'
const submitted = (o = {}) => invoice({ status: 'submitted', display_number: NUMBER, invoice_number: NUMBER, pdf_generated_at: '2026-07-01T00:00:00Z', ...o })
let w: any
const mount = async (inv = invoice()) => {
  m.getInvoice.mockResolvedValue(inv)
  m.listHistory.mockResolvedValue({ count: 0, next: null, previous: null, results: [] })
  m.getPayments.mockResolvedValue(paymentData())
  w = await mountSuspended(DetailPage, { global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { modules: ['invoices', 'configure'], permissions } } })] } })
  await flushPromises()
  return w
}
const has = (id: string) => w.find(`[data-testid="${id}"]`).exists()

beforeEach(() => { permissions = ALL_PERMISSIONS; vi.restoreAllMocks(); vi.resetAllMocks() })
afterEach(() => { w?.unmount(); w = null; vi.useRealTimers(); document.body.innerHTML = '' })

describe('actions per status', () => {
  it.each([
    ['draft', ['edit', 'preview-pdf', 'submit', 'delete'], ['view-pdf', 'download-pdf', 'cancel']],
    ['submitted', ['view-pdf', 'download-pdf', 'cancel'], ['edit', 'regenerate', 'submit', 'delete', 'preview-pdf', 'cancelled-banner']],
    ['cancelled', ['view-pdf', 'download-pdf', 'cancelled-banner'], ['edit', 'submit', 'delete', 'cancel', 'pdf-pending']],
  ] as const)('%s', async (status, shown, hidden) => {
    await mount(invoice({ status, pdf_generated_at: status === 'cancelled' ? null : 'x', cancellation_reason: 'Wrong client', cancelled_at: '2026-07-01T10:00:00Z' }))
    expect(shown.filter(id => !has(id))).toEqual([])
    expect(hidden.filter(id => has(id))).toEqual([])
    if (status === 'cancelled') expect(w.find('[data-testid="cancelled-banner"]').text()).toMatch(/1 Jul 2026.*Reason: Wrong client/)
  })
})

describe('submit', () => {
  it('asks first, then shows the number without reloading', async () => {
    m.submitInvoice.mockResolvedValue(submitted())
    const warn = vi.spyOn(message, 'warning')
    await mount()
    await w.find('[data-testid="submit"]').trigger('click')
    await flushPromises()
    expect(m.submitInvoice).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('can no longer be edited')
    ;(document.querySelector('.ant-modal-footer .ant-btn-primary') as HTMLElement).click()
    await flushPromises()
    expect(m.submitInvoice).toHaveBeenCalledWith('i1')
    expect(w.find('h1').text()).toBe(NUMBER)
    expect(has('draft-actions')).toBe(false)
    expect(m.getInvoice).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
  })

  it('says when the total was recalculated', async () => {
    m.submitInvoice.mockResolvedValue(submitted({ grand_total: '13000.00' }))
    const warn = vi.spyOn(message, 'warning')
    await mount()
    await w.vm.submit()
    expect(warn.mock.calls[0]![0]).toContain('₹13,000.00')
  })

  it.each(['SELLER_GSTIN_MISSING', 'SELLER_STATE_MISSING', 'INVOICE_PREFIX_NOT_CONFIGURED', 'INVOICE_NUMBER_TOO_LONG'])('%s links to Configure', async (code) => {
    m.submitInvoice.mockRejectedValue(apiError(code, 'Set it up', { details: null }))
    await mount()
    await w.vm.submit()
    await flushPromises()
    expect(w.find('[data-testid="invoice-error"]').text()).toContain('Set it up')
    expect(w.find('a[href="/configure?tab=invoicing"]').exists()).toBe(true)
    expect(has('submit')).toBe(true)
  })

  it('reloads when it is no longer a draft, and sends one request', async () => {
    m.submitInvoice.mockRejectedValue(apiError('INVOICE_NOT_DRAFT', 'Already submitted'))
    await mount()
    m.getInvoice.mockResolvedValue(submitted())
    await Promise.all([w.vm.submit(), w.vm.submit()])
    await flushPromises()
    expect(m.submitInvoice).toHaveBeenCalledTimes(1)
    expect(w.find('h1').text()).toBe(NUMBER)
  })
})

describe('PDF', () => {
  it('views and downloads a final invoice', async () => {
    await mount(submitted())
    await w.find('[data-testid="view-pdf"]').trigger('click')
    expect(m.openPdf).toHaveBeenCalledWith('i1', false)
    await flushPromises()
    await w.find('[data-testid="download-pdf"]').trigger('click')
    expect(m.downloadPdf).toHaveBeenCalledWith('i1', NUMBER)
  })

  it('shows a failed download', async () => {
    m.downloadPdf.mockRejectedValue(apiError('X', 'PDF failed'))
    await mount(submitted())
    await w.find('[data-testid="download-pdf"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-testid="invoice-error"]').text()).toContain('PDF failed')
  })

  it('polls until the PDF exists', async () => {
    await mount(invoice())
    vi.useFakeTimers()
    m.getInvoice.mockResolvedValue(submitted({ pdf_generated_at: null }))
    m.submitInvoice.mockResolvedValue(submitted({ pdf_generated_at: null }))
    await w.vm.submit()
    await vi.advanceTimersByTimeAsync(5000)
    expect(has('pdf-pending')).toBe(true)
    m.getInvoice.mockResolvedValue(submitted())
    await vi.advanceTimersByTimeAsync(5000)
    expect(has('pdf-pending')).toBe(false)
    const calls = m.getInvoice.mock.calls.length
    await vi.advanceTimersByTimeAsync(60000)
    expect(m.getInvoice).toHaveBeenCalledTimes(calls)
  })

  it('stops after 6 checks, and on leaving', async () => {
    m.submitInvoice.mockResolvedValue(submitted({ pdf_generated_at: null }))
    await mount(invoice())
    vi.useFakeTimers()
    m.getInvoice.mockReset().mockRejectedValue(new Error('offline'))
    await w.vm.submit()
    await vi.advanceTimersByTimeAsync(5000)
    expect(m.getInvoice).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(120000)
    expect(m.getInvoice).toHaveBeenCalledTimes(6)
    w.unmount()
    await mount(submitted({ pdf_generated_at: null }))
    const calls = m.getInvoice.mock.calls.length
    w.unmount()
    await vi.advanceTimersByTimeAsync(60000)
    expect(m.getInvoice).toHaveBeenCalledTimes(calls)
  })
})

describe('cancel', () => {
  const open = async () => {
    w = await mountSuspended(CancelInvoiceModal, { props: { open: false, invoice: submitted() } })
    await w.setProps({ open: true })
    return w.vm as any
  }

  it('needs 5 characters, not counting surrounding spaces', async () => {
    const vm = await open()
    vm.reason = ' abcd  '
    await vm.save()
    await flushPromises()
    expect(m.cancelInvoice).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('at least 5 characters')
    m.cancelInvoice.mockResolvedValue(submitted({ status: 'cancelled' }))
    vm.reason = ' abcde '
    await vm.save()
    expect(m.cancelInvoice).toHaveBeenCalledWith('i1', 'abcde')
    expect(w.emitted('cancelled')).toHaveLength(1)
  })

  it('shows the backend reason error inline', async () => {
    m.cancelInvoice.mockRejectedValue(apiError('CANCEL_REASON_REQUIRED', 'Longer please'))
    const vm = await open()
    vm.reason = 'wrong client'
    await vm.save()
    expect(vm.reasonError).toBe('Longer please')
    expect(vm.apiError).toBeNull()
  })

  it('hands a stale invoice to the page', async () => {
    m.cancelInvoice.mockRejectedValue(apiError('INVOICE_NOT_SUBMITTED', 'Already cancelled'))
    const vm = await open()
    vm.reason = 'wrong client'
    await vm.save()
    expect(w.emitted('stale')).toHaveLength(1)
  })

  it('updates the page', async () => {
    await mount(submitted())
    await w.find('[data-testid="cancel"]').trigger('click')
    m.cancelInvoice.mockResolvedValue(submitted({ status: 'cancelled', cancelled_at: '2026-07-02T10:00:00Z', cancellation_reason: 'wrong client' }))
    const modal = w.findComponent(CancelInvoiceModal)
    modal.vm.reason = 'wrong client'
    await modal.vm.save()
    await flushPromises()
    expect(has('cancelled-banner')).toBe(true)
    expect(has('cancel')).toBe(false)
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { message } from 'ant-design-vue'
import InvoiceReviewCard from '../../components/invoices/InvoiceReviewCard.vue'
import InvoicePaymentsCard from '../../components/invoices/InvoicePaymentsCard.vue'
import RecordPaymentModal from '../../components/invoices/RecordPaymentModal.vue'
import InvoiceHistoryCard from '../../components/invoices/InvoiceHistoryCard.vue'
import { toPaise } from '../../composables/useMoney'
import { proofError } from '../../composables/usePaymentProof'
import { ALL_PERMISSIONS, apiError, invoice, payment, paymentData } from './fixtures'

const m = vi.hoisted(() => ({
  listReviewers: vi.fn(), requestReview: vi.fn(), assignReviewer: vi.fn(), withdrawReview: vi.fn(), approveInvoice: vi.fn(),
  requestChanges: vi.fn(), getPayments: vi.fn(), recordPayment: vi.fn(), reversePayment: vi.fn(), addPaymentProof: vi.fn(),
  getPaymentProof: vi.fn(), listHistory: vi.fn(),
}))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))

let w: any
const mount = async (component: any, props: any, permissions = ALL_PERMISSIONS) => {
  w = await mountSuspended(component, { props, global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { permissions } } })] } })
  await flushPromises()
  return w
}
const has = (id: string) => w.find(`[data-testid="${id}"]`).exists()
beforeEach(() => { vi.restoreAllMocks(); vi.resetAllMocks() })
afterEach(() => { w?.unmount(); document.body.innerHTML = '' })

describe('review card', () => {
  const review = (o = {}) => ({ ...invoice().review, ...o })

  it('shows only the actions the backend allows', async () => {
    await mount(InvoiceReviewCard, { invoice: invoice({ review: review({ status: 'pending' }), available_actions: ['approve', 'request_changes'] }) })
    expect(['approve', 'request-changes'].every(has)).toBe(true)
    expect(['request-review', 'assign-reviewer', 'withdraw-review'].some(has)).toBe(false)
    expect(w.text()).toContain('Pending review')
  })

  it('sends for review with the chosen reviewer', async () => {
    m.listReviewers.mockResolvedValue([{ id: 'u2', name: 'Priya' }])
    m.requestReview.mockResolvedValue(invoice({ review_status: 'pending' }))
    await mount(InvoiceReviewCard, { invoice: invoice() })
    await w.vm.start('request_review')
    w.vm.reviewerId = 'u2'
    w.vm.comment = ' please check '
    await w.vm.save()
    expect(m.requestReview).toHaveBeenCalledWith('i1', { reviewer_id: 'u2', comment: 'please check' })
    expect(w.emitted('updated')[0][0].review_status).toBe('pending')
  })

  it('preselects the current reviewer, and can remove them', async () => {
    m.listReviewers.mockResolvedValue([{ id: 'u2', name: 'Priya' }])
    m.assignReviewer.mockResolvedValue(invoice())
    await mount(InvoiceReviewCard, { invoice: invoice({ review: review({ reviewer: { id: 'u2', name: 'Priya' } }) }) })
    await w.vm.start('assign_reviewer')
    expect(w.vm.reviewerId).toBe('u2')
    w.vm.reviewerId = undefined
    await w.vm.save()
    expect(m.assignReviewer).toHaveBeenCalledWith('i1', null)
  })

  it('says when nobody can review', async () => {
    m.listReviewers.mockResolvedValue([])
    await mount(InvoiceReviewCard, { invoice: invoice() })
    await w.vm.start('request_review')
    await flushPromises()
    expect(document.body.textContent).toContain('No eligible reviewers')
  })

  it('needs a comment to request changes', async () => {
    await mount(InvoiceReviewCard, { invoice: invoice({ available_actions: ['request_changes'] }) })
    await w.vm.start('request_changes')
    w.vm.comment = 'no'
    await w.vm.save()
    expect(w.vm.commentError).toBeTruthy()
    expect(m.requestChanges).not.toHaveBeenCalled()
  })

  it('reports a stale invoice, and keeps other errors in the window', async () => {
    await mount(InvoiceReviewCard, { invoice: invoice({ available_actions: ['approve'] }) })
    await w.vm.start('approve')
    m.approveInvoice.mockRejectedValue(apiError('REVIEW_OUTDATED', 'Details changed'))
    await w.vm.save()
    expect(w.vm.modalError.message).toBe('Details changed')
    expect(w.vm.mode).toBe('approve')
    m.approveInvoice.mockRejectedValue(apiError('NOT_IN_REVIEW', 'Already decided'))
    await w.vm.save()
    expect(w.emitted('stale')).toHaveLength(1)
    expect(w.vm.mode).toBeNull()
  })

  it('shows the reviewer comment', async () => {
    await mount(InvoiceReviewCard, { invoice: invoice({ review: review({ status: 'changes_requested', comment: 'Fix due date' }) }) })
    expect(w.find('[data-testid="review-comment"]').text()).toContain('Fix due date')
  })
})

describe('payments card', () => {
  const submitted = (o = {}) => invoice({ status: 'submitted', available_actions: ['record_payment', 'reverse_payment'], ...o })

  it('shows the empty state and the totals', async () => {
    m.getPayments.mockResolvedValue(paymentData())
    await mount(InvoicePaymentsCard, { invoice: submitted() })
    expect(w.text()).toContain('No payments have been recorded')
    expect(w.find('[data-testid="payment-summary"]').text()).toContain('₹12,469.00')
    expect(has('record-payment')).toBe(true)
  })

  it('hides actions that are not allowed', async () => {
    m.getPayments.mockResolvedValue(paymentData([payment()]))
    await mount(InvoicePaymentsCard, { invoice: submitted({ available_actions: [] }) }, ['invoices-list:view'])
    expect(has('record-payment') || has('reverse')).toBe(false)
    expect(w.text()).not.toContain('Add file')
  })

  it('template permissions do not allow payments on an invoice made by a template', async () => {
    m.getPayments.mockResolvedValue(paymentData([payment()]))
    const templateOnly = ALL_PERMISSIONS.filter(p => p.startsWith('invoices-recurring:'))
    await mount(InvoicePaymentsCard, { invoice: submitted({ source_type: 'recurring', available_actions: [] }) }, templateOnly)
    expect(w.text()).not.toContain('Add file')
    w.unmount()
    await mount(InvoicePaymentsCard, { invoice: submitted({ source_type: 'recurring' }) }, ['invoices-list:view', 'invoices-list:record_payment'])
    expect(w.text()).toContain('Add file')
  })

  it('reverses with a reason', async () => {
    m.getPayments.mockResolvedValue(paymentData([payment()]))
    m.reversePayment.mockResolvedValue(paymentData([payment({ status: 'reversed', reversal_reason: 'Cheque bounced', reversed_by: { id: 'u', name: 'Asha' } })]))
    await mount(InvoicePaymentsCard, { invoice: submitted() })
    await w.find('[data-testid="reverse"]').trigger('click')
    w.vm.reason = 'x'
    await w.vm.reverse()
    expect(m.reversePayment).not.toHaveBeenCalled()
    w.vm.reason = 'Cheque bounced'
    await w.vm.reverse()
    await flushPromises()
    expect(m.reversePayment).toHaveBeenCalledWith('i1', 'p1', 'Cheque bounced')
    expect(w.emitted('changed')).toHaveLength(1)
    expect(w.find('[data-testid="reversed"]').text()).toContain('Cheque bounced')
    expect(has('reverse')).toBe(false)
  })

  it('adds a file later, refusing other types', async () => {
    m.getPayments.mockResolvedValue(paymentData([payment()]))
    m.addPaymentProof.mockResolvedValue(paymentData([payment({ has_attachment: true, attachment_name: 'tds.pdf' })]))
    const error = vi.spyOn(message, 'error').mockImplementation((() => {}) as any)
    await mount(InvoicePaymentsCard, { invoice: submitted({ available_actions: ['reverse_payment'] }) }) // fully paid
    expect(w.text()).toContain('Add file')
    w.vm.attach('p1', new File(['x'], 'a.exe'))
    expect(error).toHaveBeenCalled()
    w.vm.attach('p1', new File(['x'], 'tds.pdf'))
    await flushPromises()
    expect(m.addPaymentProof).toHaveBeenCalledTimes(1)
    expect(w.text()).toContain('tds.pdf')
  })

  it('can retry after a failed load', async () => {
    m.getPayments.mockRejectedValueOnce(apiError('X', 'Offline')).mockResolvedValue(paymentData())
    await mount(InvoicePaymentsCard, { invoice: submitted() })
    expect(w.text()).toContain('Offline')
    await w.vm.load()
    expect(w.text()).not.toContain('Offline')
  })
})

describe('record payment', () => {
  const open = () => mount(RecordPaymentModal, { open: true, invoiceId: 'i1', balance: '1000.00' })

  it.each([
    [{ amount: '' }, 'amount'], [{ amount: '1.234' }, 'amount'], [{ amount: '-5' }, 'amount'], [{ amount: '0' }, 'amount'],
    [{ amount: '900.01', tds_amount: '100' }, 'amount'], [{ amount: '10', tds_amount: 'x' }, 'tds_amount'],
    [{ amount: '10', reference_number: ' ' }, 'reference_number'],
  ])('rejects %j', async (values, field) => {
    await open()
    Object.assign(w.vm.form, { reference_number: 'U1', ...values })
    await w.vm.save()
    expect(w.vm.errors[field]).toBeTruthy()
    expect(m.recordPayment).not.toHaveBeenCalled()
  })

  it('records amount plus TDS up to the balance', async () => {
    m.recordPayment.mockResolvedValue(paymentData())
    await open()
    const file = new File(['x'], 'a.pdf')
    Object.assign(w.vm.form, { amount: '900', tds_amount: '100.00', reference_number: ' U1 ', attachment: file })
    await w.vm.save()
    expect(m.recordPayment.mock.calls[0]![1]).toMatchObject({ amount: '900', tds_amount: '100.00', reference_number: 'U1', method: 'bank_transfer', attachment: file })
    expect(w.emitted('recorded')).toHaveLength(1)
  })

  it.each([{ amount: '10', method: 'cash' }, { amount: '0', tds_amount: '10' }])('needs no reference for %j', async (values) => {
    m.recordPayment.mockResolvedValue(paymentData())
    await open()
    Object.assign(w.vm.form, values)
    await w.vm.save()
    expect(m.recordPayment).toHaveBeenCalledTimes(1)
  })

  it('puts a duplicate reference next to its field', async () => {
    m.recordPayment.mockRejectedValue(apiError('DUPLICATE_PAYMENT_REFERENCE', 'Already recorded'))
    await open()
    Object.assign(w.vm.form, { amount: '10', reference_number: 'U1' })
    await w.vm.save()
    expect(w.vm.errors.reference_number).toBe('Already recorded')
  })
})

describe('history card', () => {
  const event = (o = {}) => ({ id: 1, event_type: 'edited', title: 'Edited', message: 'Invoice updated', actor: { id: 'u', name: 'Rohith' }, data: {}, occurred_at: '2026-07-01T10:00:00Z', ...o })
  const pageOf = (results: any[], next: string | null = null) => ({ count: results.length, next, previous: null, results })

  it('shows who, what changed and why', async () => {
    m.listHistory.mockResolvedValue(pageOf([
      event({ data: { changes: [{ field: 'grand_total', label: 'Grand total', old: '100.00', new: '200.00' }, { field: 'notes', label: 'Notes', old: '', new: 'Hi' }], lines_changed: true } }),
      event({ id: 0, event_type: 'cancelled', title: 'Cancelled', data: { reason: 'Wrong client' } }),
    ]))
    await mount(InvoiceHistoryCard, { invoiceId: 'i1', revision: 0 })
    for (const t of ['Edited by Rohith', '₹100.00 → ₹200.00', 'Notes: (empty) → Hi', 'Line items changed', 'Reason: Wrong client']) expect(w.text()).toContain(t)
  })

  it('loads older entries without repeating, and reloads on a new revision', async () => {
    const first = Array.from({ length: 20 }, (_, i) => event({ id: 100 - i }))
    m.listHistory.mockResolvedValueOnce(pageOf(first, 'next')).mockResolvedValueOnce(pageOf([event({ id: 81 }), event({ id: 5 })]))
    await mount(InvoiceHistoryCard, { invoiceId: 'i1', revision: 0 })
    await w.find('[data-testid="history-more"]').trigger('click')
    await flushPromises()
    expect(m.listHistory).toHaveBeenLastCalledWith('i1', { page: 2, page_size: 20 })
    expect(w.vm.events).toHaveLength(21)
    m.listHistory.mockResolvedValue(pageOf([event({ id: 200 })]))
    await w.setProps({ revision: 1 })
    await flushPromises()
    expect(w.vm.events.map((e: any) => e.id)).toEqual([200])
  })
})

it('amounts and files', () => {
  expect([toPaise('12.5'), toPaise('1000'), toPaise('1.234'), toPaise(''), toPaise('1e3')]).toEqual([1250n, 100000n, null, null, null])
  expect(proofError(new File(['x'], 'A.PDF'))).toBe('')
  expect(proofError(new File(['x'], 'a.html'))).toBeTruthy()
})

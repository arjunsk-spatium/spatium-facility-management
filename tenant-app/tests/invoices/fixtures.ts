import type { InvoiceButton, InvoiceDetail, InvoiceStatus, InvoiceLine, RecurringTemplate } from '../../composables/invoiceTypes'

const CRUD = ['view', 'create', 'update', 'delete']
const REVIEW_PAY = ['approve', 'record_payment', 'reverse_payment']
/** Every Invoices permission, as the auth store holds them. */
export const ALL_PERMISSIONS: string[] = Object.entries({
  'invoices-termsheets': [...CRUD, 'activate', 'new_version'],
  'invoices-list': [...CRUD, 'submit', 'cancel', ...REVIEW_PAY],
  'invoices-recurring': [...CRUD, 'pause_resume', 'generate'],
  'invoices-tax-settings': CRUD,
}).flatMap(([area, actions]) => actions.map(a => `${area}:${a}`))

export const line = (o: Partial<InvoiceLine> = {}): InvoiceLine => ({
  id: 'l1', line_no: 1, category: 'k1', category_name: 'Cafeteria', charge_type: null, hsn_sac_code: '996331',
  item: 'Lunch', description: 'June', quantity: '1250.000', unit_price: '9.50', period_from: null, period_to: null,
  days_billed: null, days_in_month: null, monthly_rate: null, slots: null, calc_meta: {}, amount: '11875.00',
  gst_rate: '5.00', cgst_rate: '2.50', sgst_rate: '2.50', igst_rate: '0.00',
  cgst_amount: '296.88', sgst_amount: '296.88', igst_amount: '0.00', line_total: '12468.76', ...o,
})
const ACTIONS: Record<InvoiceStatus, InvoiceButton[]> = {
  draft: ['edit', 'delete', 'request_review', 'assign_reviewer', 'submit'], submitted: ['record_payment', 'cancel'], cancelled: [],
}
export const invoice = (o: Partial<InvoiceDetail> = {}): InvoiceDetail => ({
  id: 'i1', display_number: 'DRAFT-1', invoice_number: null, source_type: 'consumption', status: 'draft',
  company: 'c1', company_name: 'Acme', facility: 'f1', facility_name: 'HQ', termsheet: null,
  invoice_date: '2026-06-30', due_date: '2026-07-07', period_from: null, period_to: null,
  subtotal: '11875.00', tax_total: '593.76', grand_total: '12469.00', is_system_generated: false, created_at: '', updated_at: '',
  financial_year: null, include_rent: false, include_parking: false, bank_account: null,
  recurring_template: null, recurring_sequence_index: null,
  place_of_supply: { id: 's1', name: 'Karnataka', state_code: '29' }, place_of_supply_overridden: false, is_intra_state: true,
  seller_name: 'Nex', seller_address: 'A', seller_state_name: 'Karnataka', seller_state_code: '29', seller_gstin: null,
  buyer_name: 'Acme', buyer_billing_address: 'B', buyer_shipping_address: '', buyer_state_name: 'Karnataka', buyer_state_code: '29', buyer_gstin: null,
  bank_details: null, cgst_total: '296.88', sgst_total: '296.88', igst_total: '0.00', round_off: '0.24',
  amount_in_words: 'Rupees Twelve Thousand', notes: '', submitted_by: null, submitted_at: null, cancelled_by: null,
  cancelled_at: null, cancellation_reason: '', pdf_generated_at: null, review_status: 'none', payment_status: 'pending', amount_paid: '0.00', tds_total: '0.00',
  balance_due: '0.00', is_overdue: false,
  review: { status: 'none', approval_required: false, reviewer: null, requested_by: null, requested_at: null, reviewed_by: null, reviewed_at: null, comment: '' },
  available_actions: o.source_type === 'rent' && (o.status ?? 'draft') === 'draft' ? ['regenerate', ...ACTIONS.draft] : ACTIONS[o.status ?? 'draft'],
  lines: [line()], ...o,
})
export const apiError = (code: string, message: string, extra: any = {}) =>
  ({ statusCode: 400, data: { code, message, error: extra } })

export const template = (o: Partial<RecurringTemplate> = {}): RecurringTemplate => ({
  id: 't1', name: 'Cafeteria', company: 'c1', company_name: 'Acme', facility: 'f1', facility_name: 'HQ',
  category: 'k1', category_name: 'Cafeteria', recurrences_per_year: 4, frequency_display: 'Quarterly', interval_months: 3,
  start_date: '2026-04-01', end_date: '2027-03-31', first_generation_date: '2026-04-01',
  next_generation_date: '2099-04-01', next_sequence_index: 0, next_period_from: '2026-04-01', next_period_to: '2026-06-30',
  can_generate_now: true, status: 'active', place_of_supply_state: null,
  payment_terms_days: null, bank_account: null, notes: '', last_generated_at: null, generated_count: 0, warnings: [],
  lines: [{ id: 'l1', line_no: 1, item: 'Lunch', description: '', hsn_sac_code: '', quantity: '1.000', unit_price: '100.00' }],
  created_at: '', updated_at: '', ...o,
})

export const payment = (o = {}) => ({
  id: 'p1', status: 'recorded', payment_date: '2026-07-01', method: 'upi', method_label: 'UPI', amount: '1000.00', tds_amount: '0.00',
  reference_number: 'U1', notes: '', has_attachment: false, attachment_name: '', recorded_by: { id: 'u1', name: 'Rohith' }, created_at: '',
  reversed_by: null, reversed_at: null, reversal_reason: '', ...o,
})
export const paymentData = (payments: any[] = [], o = {}): any => ({
  summary: { payment_status: 'pending', grand_total: '12469.00', amount_paid: '0.00', tds_total: '0.00', balance_due: '12469.00', due_date: null, is_overdue: false, ...o },
  payments,
})

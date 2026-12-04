export type Money = string           // "105000.00"
export type Qty = string             // "1.000"
export type ISODate = string         // "2027-05-01"
export type UUID = string
export interface Page<X> { count: number; next: string | null; previous: string | null; results: X[] }

export interface StateRef { id: UUID; name: string; state_code: string }

// ── categories / tax ─────────────────────────────────────────────
export type BillingChannel = 'rent' | 'general'
export interface InvoiceCategory {
    id: UUID; tenant_id: UUID | null; name: string; is_default: boolean
    billing_channel: BillingChannel; system_code: string | null
}
export interface TaxSetting {
    id: UUID; category: UUID; category_name: string; billing_channel: BillingChannel
    hsn_sac_code: string; gst_rate: string; is_default: boolean
    effective_from: ISODate; effective_to: ISODate | null
}
export type TaxSettingInput = Pick<TaxSetting, 'category' | 'hsn_sac_code' | 'gst_rate' | 'is_default' | 'effective_from' | 'effective_to'>

// ── bank / tenant ────────────────────────────────────────────────
export interface TenantBankAccount {
    id: UUID; custom_title: string; bank_name: string; account_name: string
    account_number: string            // full number from API: mask before display
    ifsc_code: string; branch: string; is_default_for_invoice: boolean
}
export interface BankAccountDetails {
    id: UUID; custom_title: string; bank_name: string; account_name: string
    account_number_masked: string; ifsc_code: string; branch: string
}
export interface TenantPII { id?: UUID; gstin?: string; address?: string; state?: UUID | null }

// ── termsheets ───────────────────────────────────────────────────
export type TermsheetStatus = 'draft' | 'active' | 'superseded' | 'expired'
export type ChargeType = 'rent' | 'parking_4w' | 'parking_2w'
export type ChargeMethod = 'escalation' | 'slab'

export interface TermsheetSlab { id?: UUID; from_date: ISODate; to_date: ISODate; monthly_amount: Money }
export interface TermsheetCharge {
    id?: UUID; charge_type: ChargeType; method: ChargeMethod
    base_amount?: Money | null; escalation_percent?: string | null
    escalation_period_months?: number | null; escalation_anchor_date?: ISODate | null
    slabs: TermsheetSlab[]
}
export interface CurrentRate {
    charge_type: ChargeType; method: ChargeMethod; base_amount: Money | null
    current_monthly_rate: Money; periods_completed: number; increase_since_start: Money
    next_change_date: ISODate | null; next_rate: Money | null
    slots: number | null; current_monthly_total: Money
}
export interface Termsheet {
    id: UUID; company: UUID; company_name: string; facility: UUID; facility_name: string
    facility_state: StateRef | null
    agreement_reference: string; agreement_date: ISODate | null
    rent_start_date: ISODate; rent_end_date: ISODate | null
    bank_account: UUID | null; bank_account_details: BankAccountDetails | null
    security_deposit: Money | null; four_wheeler_slots: number; two_wheeler_slots: number
    status: TermsheetStatus; version: number; previous_version: UUID | null; activated_at: string | null
    is_locked: boolean; notes: string; extra_fields: Record<string, any>
    charges: TermsheetCharge[]; current_rates: CurrentRate[]
    created_at: string; updated_at: string
}
export interface TermsheetInput {
    company?: UUID; facility?: UUID
    agreement_reference?: string; agreement_date?: ISODate | null
    rent_start_date?: ISODate; rent_end_date?: ISODate | null
    bank_account?: UUID | null; security_deposit?: Money | null
    four_wheeler_slots?: number; two_wheeler_slots?: number
    notes?: string; extra_fields?: Record<string, any>
    charges?: Omit<TermsheetCharge, 'id'>[]   // if sent, REPLACES the whole set
}
export type AgreementDocumentType = 'lease_deed' | 'loi' | 'term_sheet' | 'service_agreement'
export interface TermsheetDocument {
    id: UUID; document_type: string; document_type_display: string; original_filename: string
    file_size: number; file: string; created_at: string
}
export interface ScheduleRow {
    charge_type: ChargeType; period_from: ISODate; period_to: ISODate
    days_billed: number; days_in_month: number; monthly_rate: Money
    slots: number | null; amount: Money; item: string
}
export interface SchedulePreview {
    period_from: ISODate; period_to: ISODate; rows: ScheduleRow[]
    totals: Partial<Record<ChargeType, Money>>; grand_total: Money
}

// ── invoices ─────────────────────────────────────────────────────
export type InvoiceSource = 'rent' | 'consumption' | 'recurring'
export type InvoiceStatus = 'draft' | 'submitted' | 'cancelled'
export type ReviewStatus = 'none' | 'pending' | 'approved' | 'changes_requested'
export type PaymentStatus = 'pending' | 'partially_paid' | 'paid'
export interface PersonRef { id: UUID | null; name: string | null }
/** What the current user may do now, decided by the backend. */
export type InvoiceButton =
    'edit' | 'regenerate' | 'delete' | 'request_review' | 'assign_reviewer' | 'withdraw_review' | 'approve' |
    'request_changes' | 'submit' | 'record_payment' | 'reverse_payment' | 'cancel'
export interface InvoiceReview {
    status: ReviewStatus; approval_required: boolean
    reviewer: PersonRef | null; requested_by: PersonRef | null; requested_at: string | null
    reviewed_by: PersonRef | null; reviewed_at: string | null; comment: string
}

export interface InvoiceListItem {
    id: UUID; display_number: string; invoice_number: string | null
    source_type: InvoiceSource; status: InvoiceStatus
    company: UUID; company_name: string; facility: UUID | null; facility_name: string | null
    termsheet: UUID | null; invoice_date: ISODate; due_date: ISODate | null
    period_from: ISODate | null; period_to: ISODate | null
    subtotal: Money; tax_total: Money; grand_total: Money
    review_status: ReviewStatus; payment_status: PaymentStatus
    amount_paid: Money; tds_total: Money; balance_due: Money; is_overdue: boolean
    is_system_generated: boolean; created_at: string; updated_at: string
}
export interface InvoiceLine {
    id?: UUID; line_no: number; category: UUID; category_name: string
    charge_type: ChargeType | null; hsn_sac_code: string; item: string; description: string
    quantity: Qty; unit_price: Money
    period_from: ISODate | null; period_to: ISODate | null
    days_billed: number | null; days_in_month: number | null
    monthly_rate: Money | null; slots: number | null; calc_meta: Record<string, any>
    amount: Money; gst_rate: string; cgst_rate: string; sgst_rate: string; igst_rate: string
    cgst_amount: Money; sgst_amount: Money; igst_amount: Money; line_total: Money
}
export interface BankSnapshot {
    bank_name: string; account_name: string; account_number_masked: string
    ifsc_code: string; branch: string; bank_account_id: UUID
}
export interface InvoiceDetail extends Omit<InvoiceListItem, 'id' | 'display_number'> {
    id: UUID | null                    // null for rent preview
    display_number: string | null      // null for rent preview
    financial_year: string | null
    include_rent: boolean; include_parking: boolean; bank_account: UUID | null
    recurring_template: UUID | null; recurring_sequence_index: number | null
    place_of_supply: StateRef | null; place_of_supply_overridden: boolean; is_intra_state: boolean
    seller_name: string; seller_address: string; seller_state_name: string; seller_state_code: string
    seller_gstin: string | null
    buyer_name: string; buyer_billing_address: string; buyer_shipping_address: string
    buyer_state_name: string; buyer_state_code: string; buyer_gstin: string | null
    bank_details: BankSnapshot | null
    cgst_total: Money; sgst_total: Money; igst_total: Money; round_off: Money
    amount_in_words: string; notes: string
    submitted_by: UUID | null; submitted_at: string | null
    cancelled_by: UUID | null; cancelled_at: string | null; cancellation_reason: string
    pdf_generated_at: string | null
    review: InvoiceReview; available_actions: InvoiceButton[]
    lines: InvoiceLine[]
}
export interface InvoiceListParams {
    page?: number; page_size?: number; search?: string; ordering?: string
    source_type?: InvoiceSource; status?: InvoiceStatus
    review_status?: ReviewStatus; payment_status?: PaymentStatus; reviewer?: UUID
    waiting_for_approval?: boolean; needs_my_approval?: boolean
    company?: UUID; facility?: UUID; termsheet?: UUID; category?: UUID
    date_from?: ISODate; date_to?: ISODate
}
/** The list filters shared by every tab; the counts follow these. */
export type InvoiceCountParams = Pick<InvoiceListParams, 'source_type' | 'company' | 'date_from' | 'date_to' | 'search'>
export interface InvoiceCounts {
    all: number; draft: number; waiting_for_approval: number; submitted: number; cancelled: number
    needs_my_approval: number
}

// ── payments / history ───────────────────────────────────────────
export type PaymentMethod = 'bank_transfer' | 'upi' | 'cheque' | 'card' | 'cash' | 'other'
export interface InvoicePayment {
    id: UUID; status: 'recorded' | 'reversed'; payment_date: ISODate
    method: PaymentMethod; method_label: string; amount: Money; tds_amount: Money
    reference_number: string; notes: string; has_attachment: boolean; attachment_name: string
    recorded_by: PersonRef | null; created_at: string
    reversed_by: PersonRef | null; reversed_at: string | null; reversal_reason: string
}
export interface InvoicePayments {
    summary: {
        payment_status: PaymentStatus; grand_total: Money; amount_paid: Money; tds_total: Money
        balance_due: Money; due_date: ISODate | null; is_overdue: boolean
    }
    payments: InvoicePayment[]
}
export interface PaymentInput {
    payment_date: ISODate; method: PaymentMethod; amount: Money; tds_amount?: Money
    reference_number?: string; notes?: string; attachment?: File | null
}
export interface InvoiceEvent {
    id: number; event_type: string; title: string; message: string; actor: PersonRef
    data: {
        changes?: { field: string; label: string; old: string; new: string }[]; lines_changed?: boolean
        comment?: string; reason?: string; amount?: Money; tds_amount?: Money
        reference_number?: string; file?: string
    }
    occurred_at: string
}

export interface RentInvoiceRequest {
    termsheet_id: UUID; period_from: ISODate; period_to: ISODate
    include_rent: boolean; include_parking: boolean
    invoice_date?: ISODate; due_date?: ISODate | null; notes?: string
    place_of_supply_state?: UUID | null
}
export interface GeneralLineInput {
    category_id: UUID; hsn_sac_code?: string; item: string; description?: string
    quantity: Qty; unit_price: Money
}
export interface ConsumptionInvoiceRequest {
    company_id: UUID; facility_id?: UUID | null; bank_account_id?: UUID | null
    invoice_date?: ISODate; due_date?: ISODate | null
    period_from?: ISODate | null; period_to?: ISODate | null
    notes?: string; place_of_supply_state?: UUID | null
    lines: GeneralLineInput[]
}
export type RentDraftPatch = Partial<Pick<RentInvoiceRequest, 'invoice_date' | 'due_date' | 'notes' | 'place_of_supply_state'>>
export type GeneralDraftPatch = Partial<ConsumptionInvoiceRequest>

// ── recurring ────────────────────────────────────────────────────
export type RecurrencesPerYear = 2 | 4 | 12
export type TemplateStatus = 'active' | 'paused' | 'completed'
export interface RecurringLine { id?: UUID; line_no?: number; item: string; description: string; hsn_sac_code: string; quantity: Qty; unit_price: Money }
export interface RecurringTemplate {
    id: UUID; name: string; company: UUID; company_name: string
    facility: UUID | null; facility_name: string | null
    category: UUID; category_name: string
    recurrences_per_year: RecurrencesPerYear; frequency_display: string; interval_months: number
    start_date: ISODate; end_date: ISODate; first_generation_date: ISODate
    next_generation_date: ISODate | null; next_sequence_index: number
    /** Billing period of the next draft; null when completed. */
    next_period_from: ISODate | null; next_period_to: ISODate | null
    /** Generate now will create a draft today: one is due, or the next period has started. */
    can_generate_now: boolean
    status: TemplateStatus; place_of_supply_state: UUID | null
    payment_terms_days: number | null; bank_account: UUID | null; notes: string
    last_generated_at: string | null; generated_count: number
    warnings: { code: string; message: string }[]
    lines: RecurringLine[]; created_at: string; updated_at: string
}
export type RecurringTemplateInput = Partial<Omit<RecurringTemplate,
    'id' | 'company_name' | 'facility_name' | 'category_name' | 'frequency_display' | 'interval_months' |
    'next_generation_date' | 'next_sequence_index' | 'next_period_from' | 'next_period_to' | 'can_generate_now' |
    'status' | 'last_generated_at' | 'generated_count' | 'warnings' | 'created_at' | 'updated_at'>>
/** POST generate-now: `early` when the next draft was made ahead of its date; `message` is the backend's wording. */
export interface GenerateNowResult { template: RecurringTemplate; invoices: InvoiceListItem[]; early: boolean; message: string }
export interface ScheduleEntry {
    sequence_index: number; generation_date: ISODate; period_from: ISODate; period_to: ISODate
    state: 'generated' | 'due' | 'upcoming'
    invoice_id: UUID | null; invoice_number: string | null; invoice_status: InvoiceStatus | null
}

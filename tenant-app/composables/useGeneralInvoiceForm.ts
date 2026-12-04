import dayjs from 'dayjs'
import type { ConsumptionInvoiceRequest, GeneralDraftPatch, GeneralLineInput, InvoiceDetail } from './invoiceTypes'
import type { InvoiceApiError } from './useInvoiceErrors'
import { hsnFormCode } from './useHsnCodes'

export interface GeneralLineForm {
    key: number                    // UI only: keeps a row's identity when others are removed
    category: string | null
    hsn_sac_code: string           // '' = category default
    item: string
    description: string
    quantity: string
    unit_price: string
}
export interface GeneralInvoiceForm {
    company: string | null
    facility: string | null
    bank_account: string | null
    invoice_date: string | null
    due_date: string | null
    period_from: string | null
    period_to: string | null
    notes: string
    place_of_supply_state: string | null   // null = computed by the backend
    lines: GeneralLineForm[]
}
export type LineErrors = Partial<Record<keyof GeneralLineForm, string>>
export interface GeneralFormErrors { header: Record<string, string>; lines: LineErrors[] }

let nextKey = 1
export const emptyLine = (): GeneralLineForm =>
    ({ key: nextKey++, category: null, hsn_sac_code: '', item: '', description: '', quantity: '1', unit_price: '' })

export const toGeneralForm = (inv?: InvoiceDetail): GeneralInvoiceForm => ({
    company: inv?.company ?? null,
    facility: inv?.facility ?? null,
    bank_account: inv?.bank_account ?? null,
    invoice_date: inv?.invoice_date ?? dayjs().format('YYYY-MM-DD'),
    due_date: inv?.due_date ?? null,
    period_from: inv?.period_from ?? null,
    period_to: inv?.period_to ?? null,
    notes: inv?.notes ?? '',
    place_of_supply_state: inv?.place_of_supply_overridden ? inv.place_of_supply?.id ?? null : null,
    lines: inv?.lines.length
        ? inv.lines.map(l => ({
            key: nextKey++, category: l.category, hsn_sac_code: hsnFormCode(l), item: l.item,
            description: l.description, quantity: l.quantity, unit_price: l.unit_price,
        }))
        : [emptyLine()],
})

const buildLines = (form: GeneralInvoiceForm): GeneralLineInput[] => form.lines.map(l => ({
    category_id: l.category!, hsn_sac_code: l.hsn_sac_code, item: l.item.trim(), description: l.description.trim(),
    quantity: l.quantity.trim(), unit_price: l.unit_price.trim(),
}))

const buildHeader = (form: GeneralInvoiceForm) => ({
    company_id: form.company!,
    facility_id: form.facility,
    bank_account_id: form.bank_account,
    invoice_date: form.invoice_date!,
    due_date: form.due_date,
    period_from: form.period_from,
    period_to: form.period_to,
    notes: form.notes.trim(),
    place_of_supply_state: form.place_of_supply_state,
})

export const buildConsumption = (form: GeneralInvoiceForm): ConsumptionInvoiceRequest =>
    ({ ...buildHeader(form), lines: buildLines(form) })

/** Only what changed. Sending `lines` replaces the whole set, so they are left out unless edited. */
export const buildGeneralPatch = (form: GeneralInvoiceForm, inv: InvoiceDetail): GeneralDraftPatch => {
    const original = toGeneralForm(inv)
    const before = buildHeader(original) as Record<string, any>
    const patch: Record<string, any> = Object.fromEntries(
        Object.entries(buildHeader(form)).filter(([k, v]) => v !== before[k]))
    const lines = buildLines(form)
    if (JSON.stringify(lines) !== JSON.stringify(buildLines(original))) patch.lines = lines
    return patch
}

const isQuantity = (v: string) => /^\d{1,9}(\.\d{1,3})?$/.test(v) && /[1-9]/.test(v)
const isPrice = (v: string) => /^\d{1,12}(\.\d{1,2})?$/.test(v)

export const validateLine = (l: GeneralLineForm): LineErrors => {
    const e: LineErrors = {}
    if (!l.item.trim()) e.item = 'Required'
    else if (l.item.trim().length > 255) e.item = 'Maximum 255 characters'
    if (!isQuantity(l.quantity.trim())) e.quantity = 'More than 0, up to 3 decimals'
    if (!isPrice(l.unit_price.trim())) e.unit_price = '0 or more, up to 2 decimals'
    return e
}

export const validateGeneralForm = (form: GeneralInvoiceForm, inv?: InvoiceDetail): GeneralFormErrors => {
    const header: Record<string, string> = {}
    if (!form.company) header.company = 'Select a client'
    if (!form.invoice_date) header.invoice_date = 'Select a date'
    // An untouched due date moves with the invoice date on the server
    if (form.due_date && form.invoice_date && form.due_date < form.invoice_date && form.due_date !== inv?.due_date) {
        header.due_date = 'Must be on or after the invoice date'
    }
    if (!!form.period_from !== !!form.period_to) header.period = 'Enter both dates, or neither'
    else if (form.period_from && form.period_to! < form.period_from) header.period = 'End must be on or after start'
    const lines = form.lines.map((l): LineErrors => ({ ...(l.category ? {} : { category: 'Required' }), ...validateLine(l) }))
    return { header, lines }
}

export const hasErrors = (e: GeneralFormErrors) =>
    Object.keys(e.header).length > 0 || e.lines.some(l => Object.keys(l).length > 0)

const FIELD_NAMES: Record<string, string> = {
    company_id: 'company', facility_id: 'facility', bank_account_id: 'bank_account',
    period_from: 'period', period_to: 'period',
}

/** The API sends a row's errors as Python text: "{'quantity': [ErrorDetail(string='…', code='…')]}". */
export const parseRow = (text: string | undefined): LineErrors => {
    const errs: Record<string, string> = {}
    for (const m of (text ?? '').matchAll(/'(\w+)': \[ErrorDetail\(string=(['"])(.*?)\2, code=/g)) {
        errs[m[1] === 'category_id' ? 'category' : m[1]!] = m[3]!
    }
    return errs
}

/** Put backend errors on the fields and rows they belong to. */
export const generalApiErrors = (form: GeneralInvoiceForm, e: InvoiceApiError): GeneralFormErrors => {
    const header: Record<string, string> = {}
    for (const [k, v] of Object.entries(e.fields)) {
        if (k !== 'lines') header[FIELD_NAMES[k] ?? k] = v.join(' ')
    }
    const lines = form.lines.map((l, i): LineErrors => {
        const errs = parseRow(e.fields.lines?.[i])
        if (l.category && l.category === e.details.category_id) {
            if (e.code === 'CATEGORY_NOT_ALLOWED_FOR_INVOICE_TYPE') errs.category = e.message
            // an empty code in details means the category default is missing
            if (e.code === 'TAX_SETTING_MISSING' && (e.details.hsn_sac_code ?? '') === l.hsn_sac_code) {
                errs.hsn_sac_code = 'No tax setting on the invoice date'
            }
        }
        return errs
    })
    return { header, lines }
}

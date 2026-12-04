import dayjs from 'dayjs'
import { emptyLine, parseRow, validateLine, type GeneralFormErrors, type GeneralLineForm } from './useGeneralInvoiceForm'
import type { InvoiceApiError } from './useInvoiceErrors'
import type { ISODate, RecurrencesPerYear, RecurringTemplate, RecurringTemplateInput } from './invoiceTypes'

export interface RecurringForm {
    name: string
    company: string | null
    facility: string | null
    category: string | null
    recurrences_per_year: RecurrencesPerYear
    start_date: string | null
    end_date: string | null
    first_generation_date: string | null
    payment_terms_days: number | null
    bank_account: string | null
    place_of_supply_state: string | null
    notes: string
    lines: GeneralLineForm[]       // `category` is unused: the template's category applies
}

export const FREQUENCIES: { value: RecurrencesPerYear; label: string }[] = [
    { value: 2, label: 'Half-yearly' }, { value: 4, label: 'Quarterly' }, { value: 12, label: 'Monthly' },
]

/** Fields that define the series: fixed once a draft has been generated. */
export const LOCKED_FIELDS = ['company', 'category', 'recurrences_per_year', 'start_date', 'first_generation_date'] as const

/** The run counter also counts drafts that were deleted later. */
export const isTemplateLocked = (t?: Pick<RecurringTemplate, 'generated_count' | 'next_sequence_index'>): boolean =>
    !!t && (t.generated_count > 0 || t.next_sequence_index > 0)

export const toRecurringForm = (t?: RecurringTemplate): RecurringForm => ({
    name: t?.name ?? '',
    company: t?.company ?? null,
    facility: t?.facility ?? null,
    category: t?.category ?? null,
    recurrences_per_year: t?.recurrences_per_year ?? 12,
    start_date: t?.start_date ?? null,
    end_date: t?.end_date ?? null,
    first_generation_date: t?.first_generation_date ?? null,
    payment_terms_days: t?.payment_terms_days ?? null,
    bank_account: t?.bank_account ?? null,
    place_of_supply_state: t?.place_of_supply_state ?? null,
    notes: t?.notes ?? '',
    lines: t?.lines.length
        ? t.lines.map(l => ({
            ...emptyLine(), hsn_sac_code: l.hsn_sac_code, item: l.item, description: l.description,
            quantity: l.quantity, unit_price: l.unit_price,
        }))
        : [emptyLine()],
})

export const buildRecurring = (form: RecurringForm) => ({
    ...form,
    name: form.name.trim(),
    notes: form.notes.trim(),
    lines: form.lines.map(l => ({
        item: l.item.trim(), description: l.description.trim(), hsn_sac_code: l.hsn_sac_code,
        quantity: l.quantity.trim(), unit_price: l.unit_price.trim(),
    })),
}) as RecurringTemplateInput

/** Only what changed. Sending `lines` replaces the whole set. */
export const buildRecurringPatch = (form: RecurringForm, t: RecurringTemplate): RecurringTemplateInput => {
    const before = buildRecurring(toRecurringForm(t)) as Record<string, any>
    return Object.fromEntries(Object.entries(buildRecurring(form))
        .filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k]))) as RecurringTemplateInput
}

// ── schedule preview: mirrors the backend's date series ─────────────

const ISO = 'YYYY-MM-DD'
/** Always from the base date, so 31 Jan → 28 Feb → 31 Mar. */
export const addMonths = (date: ISODate, months: number): ISODate => dayjs(date).add(months, 'month').format(ISO)
const intervalOf = (f: Pick<RecurringForm, 'recurrences_per_year'>) => 12 / f.recurrences_per_year

export const earliestFirstDate = (start: ISODate, recurrences: RecurrencesPerYear): ISODate =>
    addMonths(start, -(12 / recurrences))

export interface PreviewRun { index: number; generation_date: ISODate; period_from: ISODate; period_to: ISODate }

export const previewSchedule = (
    form: Pick<RecurringForm, 'recurrences_per_year' | 'start_date' | 'end_date' | 'first_generation_date'>, max = 6,
): { runs: PreviewRun[]; more: boolean } => {
    const { start_date: start, end_date: end, first_generation_date: first } = form
    const runs: PreviewRun[] = []
    if (!start || !end || !first || end <= start) return { runs, more: false }
    const step = intervalOf(form)
    const from = (k: number) => addMonths(start, k * step)
    const fullEnd = (k: number) => dayjs(from(k + 1)).subtract(1, 'day').format(ISO)
    // Days between the first period's last day and the first draft; >= 0 means drafts are made after their period
    const delay = dayjs(first).diff(dayjs(fullEnd(0)), 'day')
    // Mirrors the backend: a shorter last period billed after it ends keeps the same delay after its own end
    const generationDate = (k: number, periodTo: string) => {
        const onCycle = addMonths(first, k * step)
        if (k === 0 || delay < 0 || periodTo >= fullEnd(k)) return onCycle
        const early = dayjs(periodTo).add(delay, 'day').format(ISO)
        return early < onCycle ? early : onCycle
    }
    for (let k = 0; k < max && from(k) <= end; k++) {
        const periodTo = fullEnd(k) < end ? fullEnd(k) : end
        runs.push({ index: k, generation_date: generationDate(k, periodTo), period_from: from(k), period_to: periodTo })
    }
    return { runs, more: from(max) <= end }
}

// ── validation ──────────────────────────────────────────────────────

export const validateRecurring = (form: RecurringForm): GeneralFormErrors => {
    const header: Record<string, string> = {}
    const name = form.name.trim()
    if (!name) header.name = 'Required'
    else if (name.length > 150) header.name = 'Maximum 150 characters'
    if (!form.company) header.company = 'Select a client'
    if (!form.category) header.category = 'Select a category'
    const { start_date: start, end_date: end, first_generation_date: first } = form
    if (!start) header.start_date = 'Select a date'
    if (!end) header.end_date = 'Select a date'
    else if (start && end <= start) header.end_date = 'Must be after the start date'
    if (!first) header.first_generation_date = 'Select a date'
    else if (start && end && !header.end_date) {
        const earliest = earliestFirstDate(start, form.recurrences_per_year)
        if (first < earliest || first > end) {
            const show = (d: string) => dayjs(d).format('D MMM YYYY')
            header.first_generation_date = `Must be from ${show(earliest)} to ${show(end)}`
        }
    }
    return { header, lines: form.lines.map(validateLine) }
}

/** Put backend errors on the fields and rows they belong to. */
export const recurringApiErrors = (form: RecurringForm, e: InvoiceApiError): GeneralFormErrors => {
    const header: Record<string, string> = {}
    for (const [k, v] of Object.entries(e.fields)) if (k !== 'lines') header[k] = v.join(' ')
    if (e.code === 'CATEGORY_NOT_ALLOWED_FOR_INVOICE_TYPE') header.category = e.message
    if (e.code === 'FACILITY_NOT_MAPPED') header.facility = e.message
    return { header, lines: form.lines.map((_, i) => parseRow(e.fields.lines?.[i])) }
}

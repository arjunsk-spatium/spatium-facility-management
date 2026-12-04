import dayjs from 'dayjs'
import type { InvoiceApiError } from './useInvoiceErrors'
import type { ChargeMethod, ChargeType, Termsheet, TermsheetCharge, TermsheetInput } from './invoiceTypes'

export const CHARGE_LABELS: Record<ChargeType, string> = {
    rent: 'Rent', parking_4w: 'Parking – 4W', parking_2w: 'Parking – 2W',
}
export const CHARGE_TYPES = Object.keys(CHARGE_LABELS) as ChargeType[]

export interface SlabForm { from_date: string | null; to_date: string | null; monthly_amount: string }
export interface ChargeForm {
    method: ChargeMethod; base_amount: string; escalation_percent: string
    escalation_period_months: number | null; escalation_anchor_date: string | null; slabs: SlabForm[]
}
export interface TermsheetFormState {
    company: string | null; facility: string | null
    agreement_reference: string; agreement_date: string | null
    rent_start_date: string | null; rent_end_date: string | null
    bank_account: string | null; security_deposit: string
    four_wheeler_slots: number | null; two_wheeler_slots: number | null
    notes: string; charges: Record<ChargeType, ChargeForm>
}
type Terms = Pick<TermsheetFormState, 'rent_start_date' | 'rent_end_date' | 'four_wheeler_slots' | 'two_wheeler_slots' | 'charges'>

export const emptyCharge = (): ChargeForm => ({
    method: 'escalation', base_amount: '', escalation_percent: '', escalation_period_months: 12,
    escalation_anchor_date: null, slabs: [],
})

const toChargeForm = (c?: TermsheetCharge): ChargeForm => c ? {
    method: c.method, base_amount: c.base_amount ?? '', escalation_percent: c.escalation_percent ?? '',
    escalation_period_months: c.escalation_period_months ?? 12, escalation_anchor_date: c.escalation_anchor_date ?? null,
    slabs: c.slabs.map(s => ({ from_date: s.from_date, to_date: s.to_date, monthly_amount: s.monthly_amount })),
} : emptyCharge()

export const chargesToForm = (charges: TermsheetCharge[] = []) =>
    Object.fromEntries(CHARGE_TYPES.map(t => [t, toChargeForm(charges.find(c => c.charge_type === t))])) as Record<ChargeType, ChargeForm>

export const toTermsheetForm = (t?: Termsheet | null): TermsheetFormState => ({
    company: t?.company ?? null, facility: t?.facility ?? null,
    agreement_reference: t?.agreement_reference ?? '', agreement_date: t?.agreement_date ?? null,
    rent_start_date: t?.rent_start_date ?? null, rent_end_date: t?.rent_end_date ?? null,
    bank_account: t?.bank_account ?? null, security_deposit: t?.security_deposit ?? '',
    four_wheeler_slots: t?.four_wheeler_slots ?? 0, two_wheeler_slots: t?.two_wheeler_slots ?? 0,
    notes: t?.notes ?? '', charges: chargesToForm(t?.charges),
})

/** Rent always; parking only while it has slots. */
export const activeChargeTypes = (f: Pick<Terms, 'four_wheeler_slots' | 'two_wheeler_slots'>): ChargeType[] =>
    CHARGE_TYPES.filter(t => t === 'rent' || (t === 'parking_4w' ? f.four_wheeler_slots : f.two_wheeler_slots))

/** A draft may be saved before a charge is filled in; untouched charges are left out of the payload. */
export const isBlankCharge = (c: ChargeForm) =>
    c.method === 'slab' ? c.slabs.length === 0 : !c.base_amount.trim() && !c.escalation_percent.trim()

export const buildCharges = (f: Terms): Omit<TermsheetCharge, 'id'>[] =>
    activeChargeTypes(f).filter(t => !isBlankCharge(f.charges[t])).map((charge_type) => {
        const c = f.charges[charge_type]
        return c.method === 'slab'
            ? {
                charge_type, method: c.method,
                slabs: c.slabs.map(s => ({ from_date: s.from_date!, to_date: s.to_date!, monthly_amount: s.monthly_amount.trim() })),
            }
            : {
                charge_type, method: c.method, base_amount: c.base_amount.trim(),
                escalation_percent: c.escalation_percent.trim(), escalation_period_months: c.escalation_period_months,
                escalation_anchor_date: c.escalation_anchor_date, slabs: [],
            }
    })

/** Fields that stay editable once a submitted invoice uses the termsheet. */
export const buildUnlockedFields = (f: TermsheetFormState): TermsheetInput => ({
    agreement_reference: f.agreement_reference.trim(), agreement_date: f.agreement_date || null,
    bank_account: f.bank_account, security_deposit: f.security_deposit.trim() || null, notes: f.notes,
})

export const buildTermsheet = (f: TermsheetFormState): TermsheetInput => ({
    ...buildUnlockedFields(f),
    rent_start_date: f.rent_start_date!, rent_end_date: f.rent_end_date || null,
    four_wheeler_slots: f.four_wheeler_slots ?? 0, two_wheeler_slots: f.two_wheeler_slots ?? 0,
    charges: buildCharges(f),
})

// ── validation ───────────────────────────────────────────────────
const MONEY = /^\d{1,12}(\.\d{1,2})?$/
const PERCENT = /^(100(\.0{1,3})?|\d{1,2}(\.\d{1,3})?)$/
const nextDay = (d: string) => dayjs(d).add(1, 'day').format('YYYY-MM-DD')
const show = (d: string) => dayjs(d).format('DD-MM-YYYY')

/** First problem in the slab table (mirrors the backend's SLAB_GAP_OR_OVERLAP). */
export const findSlabError = (slabs: SlabForm[], start: string | null, end: string | null): { index: number; message: string } | null => {
    for (const [index, s] of slabs.entries()) {
        const prev = slabs[index - 1]
        if (!s.from_date || !s.to_date) return { index, message: 'Enter both dates' }
        if (!MONEY.test(s.monthly_amount.trim())) return { index, message: 'Enter a monthly amount, up to 2 decimals' }
        if (s.to_date < s.from_date) return { index, message: 'The end date is before the start date' }
        if (!prev && start && s.from_date !== start) return { index, message: `The first slab must start on ${show(start)}` }
        if (prev?.to_date) {
            const expected = nextDay(prev.to_date)
            if (s.from_date < expected) return { index, message: `Overlaps the previous slab; it should start on ${show(expected)}` }
            if (s.from_date > expected) return { index, message: `Gap after the previous slab; it should start on ${show(expected)}` }
        }
    }
    const index = slabs.length - 1
    if (index >= 0 && end && slabs[index]!.to_date !== end) return { index, message: `The last slab must end on ${show(end)}` }
    return null
}

export const nextSlab = (slabs: SlabForm[], start: string | null, end: string | null): SlabForm => {
    const last = slabs.at(-1)
    const from_date = last ? (last.to_date ? nextDay(last.to_date) : null) : start
    return { from_date, to_date: from_date && end && end >= from_date ? end : null, monthly_amount: '' }
}

export const validateTerms = (f: Terms): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.rent_start_date) e.rent_start_date = 'Select the rent start date'
    if (f.rent_start_date && f.rent_end_date && f.rent_end_date <= f.rent_start_date) e.rent_end_date = 'Must be after the start date'
    for (const t of activeChargeTypes(f)) {
        const c = f.charges[t]
        if (isBlankCharge(c)) continue
        if (c.method === 'slab') {
            const problem = findSlabError(c.slabs, f.rent_start_date, f.rent_end_date)
            if (problem) e[t] = problem.message
        } else if (!MONEY.test(c.base_amount.trim())) e[t] = 'Enter a base amount, up to 2 decimals'
        else if (!PERCENT.test(c.escalation_percent.trim())) e[t] = 'Enter an escalation between 0 and 100%, up to 3 decimals'
        else if (!c.escalation_period_months) e[t] = 'Enter how often the rate escalates, in months'
    }
    return e
}

export const validateTermsheet = (f: TermsheetFormState): Record<string, string> => {
    const e = validateTerms(f)
    if (!f.company) e.company = 'Select a client'
    if (!f.facility) e.facility = 'Select a facility'
    if (f.security_deposit.trim() && !MONEY.test(f.security_deposit.trim())) e.security_deposit = 'Enter an amount, up to 2 decimals'
    return e
}

/** Put a backend error next to the inputs it is about. */
export const termsheetFieldErrors = (e: InvoiceApiError): Record<string, string> => {
    const out: Record<string, string> = Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v.join(' ')]))
    for (const f of e.details.fields ?? []) out[f] = e.message
    if (e.details.charge_type) out[e.details.charge_type] = e.message
    return out
}

// ── new version ──────────────────────────────────────────────────
/**
 * Charges for a new version, prefilled for editing. The backend only keeps the escalation anchor and trims
 * slabs when `charges` is omitted, so do the same here before sending an explicit set.
 */
export const chargesForNewVersion = (t: Termsheet, start: string, end: string | null): Record<ChargeType, ChargeForm> => {
    const charges = chargesToForm(t.charges)
    for (const { charge_type } of t.charges) {
        const c = charges[charge_type]
        if (c.method === 'escalation') {
            c.escalation_anchor_date = c.escalation_anchor_date || t.rent_start_date
            continue
        }
        c.slabs = c.slabs.filter(s => s.to_date! >= start && (!end || s.from_date! <= end))
        const first = c.slabs[0]
        const last = c.slabs.at(-1)
        if (first && first.from_date! < start) first.from_date = start
        if (last && end && last.to_date! > end) last.to_date = end
    }
    return charges
}

import { fetchAll, useInvoiceService } from './invoiceService'
import type { InvoiceLine, RecurringTemplate, TaxSetting } from './invoiceTypes'

type DateRange = Pick<TaxSetting, 'effective_from' | 'effective_to'>

/** ISO dates compare correctly as strings; a null end date is open-ended. */
export const isValidOn = (s: DateRange, date: string): boolean =>
    s.effective_from <= date && (!s.effective_to || s.effective_to >= date)

export const rangesOverlap = (a: DateRange, b: DateRange): boolean =>
    (!a.effective_to || a.effective_to >= b.effective_from) && (!b.effective_to || b.effective_to >= a.effective_from)

/** True when every date in `inner` is also in `outer`. */
export const rangeCovers = (outer: DateRange, inner: DateRange): boolean =>
    outer.effective_from <= inner.effective_from &&
    (!outer.effective_to || (!!inner.effective_to && outer.effective_to >= inner.effective_to))

/**
 * Code to load into a line form. An auto-filled code must go back blank: sent as-is, the
 * backend treats it as typed and the line stops following the category default.
 */
export const hsnFormCode = (line: Pick<InvoiceLine, 'hsn_sac_code' | 'calc_meta'>): string =>
    line.calc_meta?.hsn_from_tax_setting ? '' : line.hsn_sac_code

/** Date whose tax settings apply to a recurring template's next draft. */
export const templateTaxDate = (
    t: Pick<RecurringTemplate, 'first_generation_date' | 'next_generation_date' | 'next_sequence_index'>,
): string => (t.next_sequence_index > 0 && t.next_generation_date) || t.first_generation_date

// Lines that share a category share one request; nothing is kept once it settles, so edits show up.
const inFlight = new Map<string, Promise<TaxSetting[]>>()

export const useHsnCodes = () => {
    const { listTaxSettings } = useInvoiceService()

    const loadCodes = (category: string): Promise<TaxSetting[]> => {
        const pending = inFlight.get(category)
        if (pending) return pending
        const request = fetchAll(q => listTaxSettings({ ...q, category, ordering: 'created_at' }))
            .finally(() => inFlight.delete(category))
        inFlight.set(category, request)
        return request
    }

    return { loadCodes }
}

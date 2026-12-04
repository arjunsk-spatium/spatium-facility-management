export interface InvoiceApiError {
    status: number
    code: string                     // e.g. 'VALIDATION_ERROR', 'TERMSHEET_LOCKED'
    message: string                  // safe to show
    fields: Record<string, string[]> // VALIDATION_ERROR only, flattened to messages
    details: Record<string, any>     // BUSINESS_RULE only
}

/** Nested serializers (charges, slabs, lines) return objects inside the arrays; collect every message. */
const collectMessages = (v: any): string[] => {
    if (v == null) return []
    if (Array.isArray(v)) return v.flatMap(collectMessages)
    if (typeof v === 'object') return typeof v.message === 'string' ? [v.message] : Object.values(v).flatMap(collectMessages)
    return [String(v)]
}

export const toInvoiceError = (err: any): InvoiceApiError => {
    const env = err?.data ?? {}
    const rawFields = env?.error?.fields ?? {}
    const fields: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(rawFields)) {
        fields[k] = collectMessages(v)
    }
    return {
        status: err?.statusCode ?? 0,
        code: env.code ?? 'UNKNOWN',
        message: env.message ?? err?.message ?? 'Something went wrong',
        fields,
        details: env?.error?.details ?? {},
    }
}

/** Someone else changed the invoice's status: show the message and reload it. */
export const isStaleInvoice = (e: InvoiceApiError): boolean =>
    ['INVOICE_NOT_EDITABLE', 'INVOICE_NOT_DRAFT', 'INVOICE_NOT_SUBMITTED', 'INVOICE_IN_REVIEW', 'INVOICE_APPROVAL_REQUIRED',
        'ALREADY_IN_REVIEW', 'ALREADY_REVIEWED', 'NOT_IN_REVIEW', 'NOT_ASSIGNED_REVIEWER', 'SELF_APPROVAL_NOT_ALLOWED',
        'INVOICE_HAS_PAYMENTS'].includes(e.code)

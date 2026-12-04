import type * as T from './invoiceTypes'
import type { Page } from './invoiceTypes'

export const useInvoiceService = () => {
    const { $api } = useNuxtApp()
    const B = '/api/portal/invoices'
    const get = async <R>(url: string, query?: Record<string, any>) => (await $api<any>(url, { query })).data as R
    const send = async <R>(url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: any) =>
        (await $api<any>(url, { method, body }))?.data as R
    const page = (p: { page?: number; page_size?: number } = {}) => ({ page: p.page ?? 1, page_size: Math.min(p.page_size ?? 10, 100) })

    return {
        // termsheets
        listTermsheets: (q: { company?: string; facility?: string; status?: T.TermsheetStatus; search?: string; page?: number; page_size?: number } = {}) =>
            get<Page<T.Termsheet>>(`${B}/termsheets/`, { ...q, ...page(q) }),
        getTermsheet: (id: string) => get<T.Termsheet>(`${B}/termsheets/${id}/`),
        createTermsheet: (body: T.TermsheetInput) => send<T.Termsheet>(`${B}/termsheets/`, 'POST', body),
        updateTermsheet: (id: string, body: T.TermsheetInput) => send<T.Termsheet>(`${B}/termsheets/${id}/`, 'PATCH', body),
        deleteTermsheet: (id: string) => send<void>(`${B}/termsheets/${id}/`, 'DELETE'),
        activateTermsheet: (id: string) => send<T.Termsheet>(`${B}/termsheets/${id}/activate/`, 'POST'),
        newTermsheetVersion: (id: string, body: T.TermsheetInput) => send<T.Termsheet>(`${B}/termsheets/${id}/new-version/`, 'POST', body),
        getSchedulePreview: (id: string, from?: string, to?: string) =>
            get<T.SchedulePreview>(`${B}/termsheets/${id}/schedule-preview/`, { from, to }),

        listTermsheetDocuments: (id: string) =>
            get<Page<T.TermsheetDocument> | T.TermsheetDocument[]>('/api/portal/companies/documents/', { termsheet: id, page: 1, page_size: 100 }),
        uploadTermsheetDocument: (company: string, termsheet: string, type: T.AgreementDocumentType, file: File) => {
            const body = new FormData()
            body.append('company', company)
            body.append('termsheet', termsheet)
            body.append('document_type', type)
            body.append('file', file)
            return send<T.TermsheetDocument>('/api/portal/companies/documents/', 'POST', body)
        },

        // tax settings
        listTaxSettings: (q: { category?: string; is_default?: boolean; ordering?: string; page?: number; page_size?: number } = {}) =>
            get<Page<T.TaxSetting>>(`${B}/tax-settings/`, { ...q, ...page(q) }),
        createTaxSetting: (body: T.TaxSettingInput) => send<T.TaxSetting>(`${B}/tax-settings/`, 'POST', body),
        updateTaxSetting: (id: string, body: Partial<T.TaxSettingInput>) => send<T.TaxSetting>(`${B}/tax-settings/${id}/`, 'PATCH', body),
        deleteTaxSetting: (id: string) => send<void>(`${B}/tax-settings/${id}/`, 'DELETE'),

        // invoices (unified)
        listInvoices: (q: T.InvoiceListParams = {}) => get<Page<T.InvoiceListItem>>(`${B}/invoices/`, { ...q, ...page(q) }),
        getInvoiceCounts: (q: T.InvoiceCountParams = {}) => get<T.InvoiceCounts>(`${B}/invoices/counts/`, q),
        getInvoice: (id: string) => get<T.InvoiceDetail>(`${B}/invoices/${id}/`),
        updateDraft: (id: string, body: T.RentDraftPatch | T.GeneralDraftPatch) => send<T.InvoiceDetail>(`${B}/invoices/${id}/`, 'PATCH', body),
        deleteDraft: (id: string) => send<void>(`${B}/invoices/${id}/`, 'DELETE'),
        regenerateRentDraft: (id: string) => send<T.InvoiceDetail>(`${B}/invoices/${id}/regenerate/`, 'POST'),
        submitInvoice: (id: string) => send<T.InvoiceDetail>(`${B}/invoices/${id}/submit/`, 'POST'),
        cancelInvoice: (id: string, reason: string) => send<T.InvoiceDetail>(`${B}/invoices/${id}/cancel/`, 'POST', { reason }),

        // review
        listReviewers: (id: string) => get<T.PersonRef[]>(`${B}/invoices/${id}/reviewers/`),
        requestReview: (id: string, body: { reviewer_id?: string | null; comment?: string }) =>
            send<T.InvoiceDetail>(`${B}/invoices/${id}/request-review/`, 'POST', body),
        assignReviewer: (id: string, reviewer_id: string | null) =>
            send<T.InvoiceDetail>(`${B}/invoices/${id}/assign-reviewer/`, 'POST', { reviewer_id }),
        withdrawReview: (id: string) => send<T.InvoiceDetail>(`${B}/invoices/${id}/withdraw-review/`, 'POST'),
        approveInvoice: (id: string, comment: string) => send<T.InvoiceDetail>(`${B}/invoices/${id}/approve/`, 'POST', { comment }),
        requestChanges: (id: string, comment: string) => send<T.InvoiceDetail>(`${B}/invoices/${id}/request-changes/`, 'POST', { comment }),

        // payments
        getPayments: (id: string) => get<T.InvoicePayments>(`${B}/invoices/${id}/payments/`),
        recordPayment: (id: string, { attachment, ...fields }: T.PaymentInput) => {
            if (!attachment) return send<T.InvoicePayments>(`${B}/invoices/${id}/payments/`, 'POST', fields)
            const body = new FormData()
            for (const [k, v] of Object.entries(fields)) if (v !== undefined) body.append(k, v)
            body.append('attachment', attachment)
            return send<T.InvoicePayments>(`${B}/invoices/${id}/payments/`, 'POST', body)
        },
        reversePayment: (id: string, paymentId: string, reason: string) =>
            send<T.InvoicePayments>(`${B}/invoices/${id}/payments/${paymentId}/reverse/`, 'POST', { reason }),
        addPaymentProof: (id: string, paymentId: string, file: File) => {
            const body = new FormData()
            body.append('attachment', file)
            return send<T.InvoicePayments>(`${B}/invoices/${id}/payments/${paymentId}/attachment/`, 'POST', body)
        },
        getPaymentProof: (id: string, paymentId: string) =>
            $api<Blob>(`${B}/invoices/${id}/payments/${paymentId}/attachment/`, { responseType: 'blob' }),

        // history
        listHistory: (id: string, q: { page?: number; page_size?: number } = {}) =>
            get<Page<T.InvoiceEvent>>(`${B}/invoices/${id}/history/`, page(q)),

        // rent / consumption
        previewRentInvoice: (body: T.RentInvoiceRequest) => send<T.InvoiceDetail>(`${B}/rent-invoices/preview/`, 'POST', body),
        createRentInvoice: (body: T.RentInvoiceRequest) => send<T.InvoiceDetail>(`${B}/rent-invoices/`, 'POST', body),
        createConsumptionInvoice: (body: T.ConsumptionInvoiceRequest) => send<T.InvoiceDetail>(`${B}/consumption-invoices/`, 'POST', body),

        // recurring
        listTemplates: (q: { company?: string; facility?: string; category?: string; status?: T.TemplateStatus; search?: string; page?: number; page_size?: number } = {}) =>
            get<Page<T.RecurringTemplate>>(`${B}/recurring-templates/`, { ...q, ...page(q) }),
        getTemplate: (id: string) => get<T.RecurringTemplate>(`${B}/recurring-templates/${id}/`),
        createTemplate: (body: T.RecurringTemplateInput) => send<T.RecurringTemplate>(`${B}/recurring-templates/`, 'POST', body),
        updateTemplate: (id: string, body: T.RecurringTemplateInput) => send<T.RecurringTemplate>(`${B}/recurring-templates/${id}/`, 'PATCH', body),
        deleteTemplate: (id: string) => send<void>(`${B}/recurring-templates/${id}/`, 'DELETE'),
        pauseTemplate: (id: string) => send<T.RecurringTemplate>(`${B}/recurring-templates/${id}/pause/`, 'POST'),
        resumeTemplate: (id: string) => send<T.RecurringTemplate>(`${B}/recurring-templates/${id}/resume/`, 'POST'),
        generateNow: async (id: string): Promise<T.GenerateNowResult> => {
            const res = await $api<any>(`${B}/recurring-templates/${id}/generate-now/`, { method: 'POST' })
            return { ...res.data, early: !!res.data?.early, message: res.message }
        },
        getTemplateSchedule: (id: string) => get<T.ScheduleEntry[]>(`${B}/recurring-templates/${id}/schedule/`),

        // related masters (outside /invoices)
        listCategories: (channel?: T.BillingChannel) =>
            get<Page<T.InvoiceCategory> | T.InvoiceCategory[]>('/api/portal/masters/invoice-categories/', { billing_channel: channel, page: 1, page_size: 100 }),
        listBankAccounts: () => get<Page<T.TenantBankAccount> | T.TenantBankAccount[]>('/api/portal/tenants/bank-accounts/', { page: 1, page_size: 100 }),
        getTenantPII: () => get<T.TenantPII | null>('/api/portal/tenants/pii/'),
        updateTenantPII: (body: Partial<T.TenantPII>) => send<T.TenantPII>('/api/portal/tenants/pii/', 'PATCH', body),
    }
}

/** Invoice lists return 10 rows by default (max 100): read every page. */
export const fetchAll = async <X>(list: (q: { page: number; page_size: number }) => Promise<Page<X>>): Promise<X[]> => {
    const all: X[] = []
    for (let p = 1; ; p++) {
        const res = await list({ page: p, page_size: 100 })
        all.push(...res.results)
        if (!res.next) return all
    }
}

/** Some existing list endpoints aren't paginated; normalise either shape. */
export const asList = <X>(d: { results: X[] } | X[] | null | undefined): X[] => (Array.isArray(d) ? d : d?.results ?? [])

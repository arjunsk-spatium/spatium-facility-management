import type { InvoiceSource } from './invoiceTypes'

/** Permission prefix of each Invoices submodule: the menu key its name maps to in useModuleRegistry. */
const AREAS = {
    termsheet: 'invoices-termsheets',
    invoice: 'invoices-list',         // "All Invoices": every invoice, whatever its source_type
    templates: 'invoices-recurring',  // "Recurring Templates": templates only
    tax: 'invoices-tax-settings',
} as const
export type InvoiceArea = keyof typeof AREAS
export type InvoiceAction =
    'view' | 'create' | 'update' | 'delete' | 'submit' | 'cancel' | 'activate' | 'new_version' | 'pause_resume' | 'generate' |
    'approve' | 'record_payment' | 'reverse_payment'

/** The invoice types, for tabs and labels. Permissions do not depend on the type. */
export const INVOICE_SOURCES: InvoiceSource[] = ['rent', 'consumption', 'recurring']

const has = (permissions: string[], area: InvoiceArea, action: InvoiceAction) => permissions.includes(`${AREAS[area]}:${action}`)
const viewsInvoices = (permissions: string[]) => has(permissions, 'invoice', 'view')

/** Menu keys the user may see: each Invoices link needs View on its submodule. */
export const invoiceMenuKeys = (permissions: string[]): string[] =>
    (Object.keys(AREAS) as InvoiceArea[]).filter(a => has(permissions, a, 'view')).map(a => AREAS[a])

const ROUTES: [RegExp, InvoiceArea, InvoiceAction][] = [
    [/^\/invoices\/rent\/new$/, 'invoice', 'create'],
    [/^\/invoices\/consumption\/new$/, 'invoice', 'create'],
    [/^\/invoices\/recurring\/new$/, 'templates', 'create'],
    [/^\/invoices\/recurring(\/|$)/, 'templates', 'view'],
    [/^\/invoices\/termsheets\/new$/, 'termsheet', 'create'],
    [/^\/invoices\/termsheets(\/|$)/, 'termsheet', 'view'],
    [/^\/invoices\/tax-settings$/, 'tax', 'view'],
]

/** Can the user open this /invoices path? The list and detail need View on All Invoices. */
export const canOpenInvoiceRoute = (path: string, permissions: string[]): boolean => {
    const clean = path.replace(/\/+$/, '')
    const rule = ROUTES.find(([re]) => re.test(clean))
    return rule ? has(permissions, rule[1], rule[2]) : viewsInvoices(permissions)
}

/**
 * can('invoice', action) covers every invoice (rent, consumption and those made by a template);
 * can('templates', action) covers recurring templates only. An invoice's source_type is not an area.
 */
export const useInvoicePermissions = () => {
    const authStore = useAuthStore()
    const can = (area: InvoiceArea, action: InvoiceAction): boolean => has(authStore.permissions, area, action)
    return { can }
}

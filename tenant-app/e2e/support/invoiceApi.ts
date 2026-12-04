import type { Page, Request } from '@playwright/test'
import { ALL_PERMISSIONS, invoice, line, paymentData, template } from '../../tests/invoices/fixtures'
import { termsheet } from '../../tests/invoices/termsheetFixtures'

export const NUMBER = 'NXS/26-27/00001'

/**
 * A small in-memory backend. Every /api/ request is answered here, so nothing reaches a real one:
 * logging in needs an emailed OTP, and submitting uses up an invoice number for good.
 */
export async function mockInvoiceApi(page: Page, o: { seed?: boolean; dark?: boolean; permissions?: string[] } = {}) {
  // { name: 'All Invoices', permissions: [{ key: 'view' }] }, … as the backend lists them
  const NAMES: Record<string, string> = { 'invoices-termsheets': 'Termsheet', 'invoices-list': 'All Invoices', 'invoices-recurring': 'Recurring Templates', 'invoices-tax-settings': 'Tax Settings' }
  const granted = o.permissions ?? ALL_PERMISSIONS
  const submodules = Object.entries(NAMES).map(([key, name]) => ({
    name, permissions: granted.filter(p => p.startsWith(`${key}:`)).map(p => ({ key: p.split(':')[1] })),
  })).filter(s => s.permissions.length)
  const calls: { method: string; path: string; body: any }[] = []
  const unknown: string[] = []
  const rentLine = line({ category_name: 'Rent', charge_type: 'rent', hsn_sac_code: '997212', item: 'Rent', description: '100000.00 × 30/30 days', quantity: '1.000', unit_price: '100000.00', amount: '100000.00', gst_rate: '18.00', cgst_rate: '9.00', sgst_rate: '9.00', cgst_amount: '9000.00', sgst_amount: '9000.00', line_total: '118000.00', period_from: '2026-06-01', period_to: '2026-06-30', days_billed: 30, days_in_month: 30 })
  const rentInvoice = () => invoice({ source_type: 'rent', termsheet: 't1', display_number: 'DRAFT-0001', lines: [rentLine], subtotal: '100000.00', tax_total: '18000.00', cgst_total: '9000.00', sgst_total: '9000.00', round_off: '0.00', grand_total: '118000.00', period_from: '2026-06-01', period_to: '2026-06-30' })

  let sheet: any = o.seed ? termsheet({ status: 'active' }) : null
  let inv: any = o.seed ? rentInvoice() : null
  if (inv && !granted.includes('invoices-list:update')) inv.available_actions = []
  const recurring = template({ warnings: [{ code: 'TAX_SETTING_MISSING', message: 'Some lines have no tax setting.' }] })
  const list = (rows: any[]) => ({ count: rows.length, next: null, previous: null, results: rows })
  const setting = { id: 'x1', category: 'k1', category_name: 'Cafeteria', billing_channel: 'general', hsn_sac_code: '996331', gst_rate: '5.00', is_default: true, effective_from: '2026-04-01', effective_to: null }

  const answer = (method: string, path: string, body: any): any => {
    const is = (m: string, re: RegExp) => m === method && re.test(path)
    // app shell
    if (is('POST', /tenants\/public\/domain\/$/)) return { tenant_id: 'tenant', name: 'Acme Spaces', branding: {} }
    if (is('GET', /modules\/user\/list/)) return [
      { module: 'Invoices', submodules },
      { module: 'Configure', submodules: [{ name: 'Configure', permissions: ['view', 'create', 'update', 'delete'].map(key => ({ key })) }] },
    ]
    // masters
    if (is('GET', /all_companies\/$/)) return list([{ id: 'c1', name: 'Acme Pvt Ltd' }])
    if (is('GET', /all_companies\/c1\/$/)) return { id: 'c1', name: 'Acme Pvt Ltd' }
    if (is('GET', /companies\/mappings\/$/)) return list([{ id: 'm1', facility_id: 'f1', facility_name: 'HQ Tower' }])
    if (is('GET', /companies\/documents\/$/)) return list([])
    if (is('GET', /masters\/countries\/$/)) return { data: list([{ id: 'in', name: 'India', iso2: 'IN' }]) } // nested once more by this API
    if (is('GET', /masters\/states\/$/)) return { data: list([{ id: 's1', name: 'Karnataka', state_code: '29' }]) } // nested once more by this API
    if (is('GET', /invoice-categories\/$/)) return list([{ id: 'k1', name: 'Cafeteria', billing_channel: 'general' }])
    if (is('GET', /bank-accounts\/$/)) return list([{ id: 'b1', bank_name: 'HDFC Bank', account_name: 'Nex', account_number: '00001234', ifsc_code: 'HDFC0000123', branch: 'K', custom_title: '', is_default_for_invoice: true }])
    if (is('GET', /tenants\/pii\/$/)) return { id: 'p1', gstin: '29ABCDE1234F1Z5', address: 'Bengaluru', state: 's1' }
    if (is('GET', /tax-settings\/$/)) return list([setting])
    // termsheets
    if (is('GET', /invoices\/termsheets\/$/)) return list(sheet ? [sheet] : [])
    if (is('POST', /invoices\/termsheets\/$/)) return (sheet = termsheet({ ...body, charges: body.charges, status: 'draft', current_rates: [], four_wheeler_slots: 0 }))
    if (is('GET', /termsheets\/t1\/schedule-preview\/$/)) return { rows: [{ charge_type: 'rent', item: 'Rent', period_from: '2026-06-01', period_to: '2026-06-30', days_billed: 30, days_in_month: 30, monthly_rate: '100000.00', slots: null, amount: '100000.00' }], totals: { rent: '100000.00' }, grand_total: '100000.00' }
    if (is('POST', /termsheets\/t1\/activate\/$/)) return (sheet = { ...sheet, status: 'active', current_rates: termsheet().current_rates.slice(0, 1) })
    if (is('GET', /termsheets\/t1\/$/)) return sheet
    // invoices
    if (is('POST', /rent-invoices\/preview\/$/)) return { ...rentInvoice(), id: null, display_number: null }
    if (is('POST', /rent-invoices\/$/)) return (inv = rentInvoice())
    if (is('GET', /invoices\/invoices\/counts\/$/)) return { all: inv ? 1 : 0, draft: 0, waiting_for_approval: 0, submitted: 0, cancelled: 0, needs_my_approval: 0 }
    if (is('GET', /portal\/notifications\/unread-count\/$/)) return { unread: 0 }
    if (is('GET', /portal\/notifications\/$/)) return list([])
    if (is('GET', /invoices\/invoices\/$/)) return list(inv ? [inv] : [])
    if (is('GET', /invoices\/i1\/$/)) return inv
    if (is('GET', /invoices\/i1\/payments\/$/)) return paymentData()
    if (is('GET', /invoices\/i1\/history\/$/)) return list([{ id: 1, event_type: 'created', title: 'Created', message: 'Invoice created', actor: { id: 'u', name: 'Rohith' }, data: {}, occurred_at: '2026-06-30T10:00:00Z' }])
    if (is('POST', /invoices\/i1\/submit\/$/)) {
      sheet = { ...sheet, is_locked: true }
      return (inv = { ...inv, status: 'submitted', available_actions: ['record_payment', 'cancel'], display_number: NUMBER, invoice_number: NUMBER, submitted_at: '2026-06-30T10:00:00Z', pdf_generated_at: '2026-06-30T10:00:05Z' })
    }
    if (is('POST', /invoices\/i1\/cancel\/$/)) return (inv = { ...inv, status: 'cancelled', available_actions: [], cancelled_at: '2026-07-01T10:00:00Z', cancellation_reason: body.reason })
    // recurring
    if (is('GET', /recurring-templates\/$/)) return list([recurring])
    if (is('GET', /recurring-templates\/t1\/schedule\/$/)) return [0, 1, 2, 3].map(k => ({ sequence_index: k, generation_date: `2099-0${k + 1}-01`, period_from: '2026-04-01', period_to: '2026-06-30', state: k ? 'upcoming' : 'due', invoice_id: null, invoice_number: null, invoice_status: null }))
    if (is('GET', /recurring-templates\/t1\/$/)) return recurring
    if (is('POST', /recurring-templates\/t1\/generate-now\/$/)) return { template: recurring, invoices: [], early: true }
    unknown.push(`${method} ${path}`)
    return list([])
  }

  const bodyOf = (r: Request) => { try { return r.postDataJSON() } catch { return null } }
  await page.route(() => true, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (!url.pathname.startsWith('/api/')) {
      return /(^|\.)localhost$/.test(url.hostname) || url.protocol === 'blob:' ? route.continue() : route.abort()
    }
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const body = bodyOf(req)
    calls.push({ method: req.method(), path: url.pathname, body })
    if (/\/(preview-)?pdf\/$/.test(url.pathname)) {
      return route.fulfill({ status: 200, headers: cors, contentType: 'application/pdf', body: '%PDF-1.4\n%%EOF' })
    }
    return route.fulfill({ status: 200, headers: cors, json: { success: true, code: 'OK', message: 'OK', data: answer(req.method(), url.pathname, body) } })
  })
  await page.addInitScript((dark) => {
    localStorage.setItem('color-mode', dark ? 'dark' : 'light')
    localStorage.setItem('access_token', 'e2e')
    localStorage.setItem('refresh_token', 'e2e')
    localStorage.setItem('auth_user', JSON.stringify({ id: 'u1', full_name: 'Test User', email: 'test@example.com' }))
  }, o.dark)
  return { calls, unknown }
}

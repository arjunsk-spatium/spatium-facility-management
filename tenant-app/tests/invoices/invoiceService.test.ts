import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { useInvoiceService, asList } from '../../composables/invoiceService'

const B = '/api/portal/invoices'
const mockFetch = vi.fn()

describe('invoiceService', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    mockFetch.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ success: true, data: { ok: 1 } }) }))
    vi.stubGlobal('fetch', mockFetch)
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  })
  afterEach(() => vi.unstubAllGlobals())

  const last = () => {
    const [url, init] = mockFetch.mock.calls.at(-1)!
    const u = new URL(url, 'http://x')
    return { path: u.pathname, query: Object.fromEntries(u.searchParams), method: init.method, body: init.body ? JSON.parse(init.body) : undefined }
  }

  const s = () => useInvoiceService() as any
  const body = { a: '1' }
  // [function, args, method, path, body]
  const cases: [string, any[], string, string, any?][] = [
    ['getTermsheet', ['t'], 'GET', `${B}/termsheets/t/`],
    ['createTermsheet', [body], 'POST', `${B}/termsheets/`, body],
    ['updateTermsheet', ['t', body], 'PATCH', `${B}/termsheets/t/`, body],
    ['deleteTermsheet', ['t'], 'DELETE', `${B}/termsheets/t/`],
    ['activateTermsheet', ['t'], 'POST', `${B}/termsheets/t/activate/`],
    ['newTermsheetVersion', ['t', body], 'POST', `${B}/termsheets/t/new-version/`, body],
    ['createTaxSetting', [body], 'POST', `${B}/tax-settings/`, body],
    ['updateTaxSetting', ['x', body], 'PATCH', `${B}/tax-settings/x/`, body],
    ['deleteTaxSetting', ['x'], 'DELETE', `${B}/tax-settings/x/`],
    ['getInvoice', ['i'], 'GET', `${B}/invoices/i/`],
    ['updateDraft', ['i', body], 'PATCH', `${B}/invoices/i/`, body],
    ['deleteDraft', ['i'], 'DELETE', `${B}/invoices/i/`],
    ['regenerateRentDraft', ['i'], 'POST', `${B}/invoices/i/regenerate/`],
    ['submitInvoice', ['i'], 'POST', `${B}/invoices/i/submit/`],
    ['cancelInvoice', ['i', 'wrong client'], 'POST', `${B}/invoices/i/cancel/`, { reason: 'wrong client' }],
    ['previewRentInvoice', [body], 'POST', `${B}/rent-invoices/preview/`, body],
    ['createRentInvoice', [body], 'POST', `${B}/rent-invoices/`, body],
    ['createConsumptionInvoice', [body], 'POST', `${B}/consumption-invoices/`, body],
    ['getTemplate', ['r'], 'GET', `${B}/recurring-templates/r/`],
    ['createTemplate', [body], 'POST', `${B}/recurring-templates/`, body],
    ['updateTemplate', ['r', body], 'PATCH', `${B}/recurring-templates/r/`, body],
    ['deleteTemplate', ['r'], 'DELETE', `${B}/recurring-templates/r/`],
    ['pauseTemplate', ['r'], 'POST', `${B}/recurring-templates/r/pause/`],
    ['resumeTemplate', ['r'], 'POST', `${B}/recurring-templates/r/resume/`],
    ['getTemplateSchedule', ['r'], 'GET', `${B}/recurring-templates/r/schedule/`],
    ['getTenantPII', [], 'GET', '/api/portal/tenants/pii/'],
    ['updateTenantPII', [body], 'PATCH', '/api/portal/tenants/pii/', body],
  ]
  it('generateNow returns the drafts, early and the backend message', async () => {
    mockFetch.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({
      success: true, code: 'RECURRING_GENERATED', message: 'Draft for 01 Nov 2026 – 30 Nov 2026 generated ahead of schedule.',
      data: { template: { id: 'r' }, invoices: [{ id: 'i' }], early: true } }) }))
    expect(await s().generateNow('r')).toEqual({ template: { id: 'r' }, invoices: [{ id: 'i' }], early: true,
      message: 'Draft for 01 Nov 2026 – 30 Nov 2026 generated ahead of schedule.' })
    expect(last()).toEqual({ path: `${B}/recurring-templates/r/generate-now/`, query: {}, method: 'POST', body: undefined })
  })

  it.each(cases)('%s', async (fn, args, method, path, expected) => {
    expect(await s()[fn](...args)).toEqual({ ok: 1 })
    expect(last()).toEqual({ path, query: {}, method, body: expected })
  })

  it.each([
    ['listTermsheets', 'termsheets'], ['listTaxSettings', 'tax-settings'],
    ['listInvoices', 'invoices'], ['listTemplates', 'recurring-templates'],
  ])('%s always paginates and caps page_size at 100', async (fn, path) => {
    await s()[fn]()
    expect(last()).toMatchObject({ path: `${B}/${path}/`, method: 'GET', query: { page: '1', page_size: '10' } })
    await s()[fn]({ page: 3, page_size: 500 })
    expect(last().query).toEqual({ page: '3', page_size: '100' })
  })

  it('passes filters and the schedule range', async () => {
    await s().listInvoices({ status: 'draft', company: 'c', search: undefined })
    expect(last().query).toEqual({ status: 'draft', company: 'c', page: '1', page_size: '10' })
    await s().getSchedulePreview('t', '2027-03-01', '2027-04-30')
    expect(last()).toMatchObject({ path: `${B}/termsheets/t/schedule-preview/`, query: { from: '2027-03-01', to: '2027-04-30' } })
  })

  it('lists masters', async () => {
    await s().listCategories('general')
    expect(last()).toMatchObject({ path: '/api/portal/masters/invoice-categories/', query: { billing_channel: 'general' } })
    await s().listCategories()
    expect(last().query).not.toHaveProperty('billing_channel')
    await s().listBankAccounts()
    expect(last().path).toBe('/api/portal/tenants/bank-accounts/')
  })

  it('documents', async () => {
    await s().listTermsheetDocuments('t')
    expect(last()).toMatchObject({ path: '/api/portal/companies/documents/', query: { termsheet: 't' } })
    await s().uploadTermsheetDocument('c', 't', 'loi', new File(['x'], 'a.pdf'))
    const form = mockFetch.mock.calls.at(-1)![1].body as FormData
    expect([form.get('company'), form.get('termsheet'), form.get('document_type')]).toEqual(['c', 't', 'loi'])
  })

  it('asList normalises both shapes', () => {
    expect(asList([1])).toEqual([1])
    expect(asList({ results: [2] })).toEqual([2])
    expect(asList(null)).toEqual([])
  })
})

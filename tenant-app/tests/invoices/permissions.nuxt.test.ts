import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import InvoiceList from '../../app/pages/invoices/index.vue'
import InvoiceDetail from '../../app/pages/invoices/[id].vue'
import RecurringList from '../../app/pages/invoices/recurring/index.vue'
import RecurringDetail from '../../app/pages/invoices/recurring/[id].vue'
import TermsheetList from '../../app/pages/invoices/termsheets/index.vue'
import TermsheetDetail from '../../app/pages/invoices/termsheets/[id].vue'
import TaxSettings from '../../app/pages/invoices/tax-settings/index.vue'
import { canOpenInvoiceRoute } from '../../composables/useInvoicePermissions'
import { ALL_PERMISSIONS, invoice, template } from './fixtures'
import { termsheet } from './termsheetFixtures'

vi.setConfig({ testTimeout: 20000 })

const api = vi.hoisted(() => ({} as Record<string, any>))
const { route } = vi.hoisted(() => ({ route: { path: '/', query: {}, params: { id: 'x' }, meta: {} } }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => api }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => api }))
vi.mock('../../composables/useIndianStates', () => ({ useIndianStates: () => api }))
mockNuxtImport('useRoute', () => () => route)

const page = (results: any[]) => ({ count: results.length, next: null, results })
const setting = { id: 's', category: 'k1', category_name: 'C', billing_channel: 'general', hsn_sac_code: '996331', gst_rate: '5.00', is_default: false, effective_from: '2020-01-01', effective_to: null }
let w: any
const mount = async (c: any, permissions: string[]) => {
  w = await mountSuspended(c, { global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { token: 't', user: {}, modules: ['invoices'], permissions } } })] } })
  await flushPromises()
}
const ids = (names: string[]) => names.filter(n => w.find(`[data-testid="${n}"]`).exists())
const texts = () => w.findAll('button').map((b: any) => b.text()).filter(Boolean)

beforeEach(() => {
  Object.assign(api, {
    getAllCompanies: async () => ({ companies: [] }), getCompanyById: async () => null, getCompanyFacilities: async () => [], loadStates: async () => [],
    listCategories: async () => [{ id: 'k2', name: 'Uncovered' }], listBankAccounts: async () => [], listTermsheetDocuments: async () => [],
    listInvoices: async () => page([invoice({ id: 'a', source_type: 'rent' }), invoice({ id: 'b', source_type: 'consumption' })]),
    listTemplates: async () => page([template()]), getTemplate: async () => template(), getTemplateSchedule: async () => [],
    listTermsheets: async () => page([termsheet()]), getSchedulePreview: async () => ({ rows: [], totals: {}, grand_total: '0.00' }),
    listTaxSettings: async () => page([setting]),
  })
})
afterEach(() => { w?.unmount(); document.body.innerHTML = '' })

describe('invoice buttons', () => {
  // The backend works out the buttons from the All Invoices permissions
  const draftIds = ['edit', 'regenerate', 'preview-pdf', 'delete', 'submit']
  it.each([
    [[], ['preview-pdf']], [['edit', 'regenerate'], ['edit', 'regenerate', 'preview-pdf']],
    [['delete'], ['preview-pdf', 'delete']], [['submit'], ['preview-pdf', 'submit']],
  ] as any[])('draft with %j', async (available_actions, shown) => {
    api.getInvoice = async () => invoice({ source_type: 'rent', available_actions })
    await mount(InvoiceDetail, ['invoices-list:view'])
    expect(ids(draftIds)).toEqual(shown)
  })

  it.each([[[], []], [['cancel'], ['cancel']]] as any[])('submitted with %j', async (available_actions, shown) => {
    api.getInvoice = async () => invoice({ source_type: 'rent', status: 'submitted', pdf_generated_at: 'x', available_actions })
    await mount(InvoiceDetail, ['invoices-list:view'])
    expect(ids(['cancel'])).toEqual(shown)
  })

  it('list: Delete and New invoice follow All Invoices, whatever the type', async () => {
    await mount(InvoiceList, ['invoices-list:view'])
    expect(texts().filter((t: string) => t === 'Delete')).toHaveLength(0)
    expect(ids(['new-invoice'])).toEqual([])
    expect(w.vm.sources.map((s: any) => s.value)).toEqual(['rent', 'consumption', 'recurring'])
    w.unmount()
    await mount(InvoiceList, ['invoices-list:view', 'invoices-list:delete', 'invoices-list:create'])
    expect(texts().filter((t: string) => t === 'Delete')).toHaveLength(2)
    expect(w.vm.canCreate).toBe(true)
  })

  it('template permissions alone give no invoice list, no Delete and no type tabs', async () => {
    api.listInvoices = async () => page([invoice({ id: 'r', source_type: 'recurring' })])
    const templateOnly = ALL_PERMISSIONS.filter(p => p.startsWith('invoices-recurring:'))
    expect(canOpenInvoiceRoute('/invoices', templateOnly)).toBe(false)
    expect(canOpenInvoiceRoute('/invoices/r', templateOnly)).toBe(false)
    expect(canOpenInvoiceRoute('/invoices/recurring/new', templateOnly)).toBe(true)
    await mount(InvoiceList, templateOnly)
    expect(texts().filter((t: string) => t === 'Delete')).toHaveLength(0)
    expect(w.vm.sources).toEqual([])
    expect(w.vm.canApprove).toBe(false)
  })
})

describe('recurring', () => {
  it.each([
    [[], []], [['update'], ['edit']], [['delete'], ['delete']], [['pause_resume'], ['pause']], [['generate'], ['generate-now']],
  ])('template with %s shows %s', async (granted, shown) => {
    await mount(RecurringDetail, ['invoices-recurring:view', ...granted.map(g => `invoices-recurring:${g}`)])
    expect(ids(['pause', 'edit', 'generate-now', 'delete'])).toEqual(shown)
  })
  it('resume', async () => {
    api.getTemplate = async () => template({ status: 'paused' })
    await mount(RecurringDetail, ['invoices-recurring:view'])
    expect(ids(['resume'])).toEqual([])
    w.unmount()
    await mount(RecurringDetail, ['invoices-recurring:view', 'invoices-recurring:pause_resume'])
    expect(ids(['resume'])).toEqual(['resume'])
  })
  it('list', async () => {
    await mount(RecurringList, ['invoices-recurring:view'])
    expect(texts().filter((t: string) => /New template|Pause/.test(t))).toEqual([])
    w.unmount()
    await mount(RecurringList, ['invoices-recurring:view', 'invoices-recurring:create', 'invoices-recurring:pause_resume'])
    expect(texts().filter((t: string) => /New template|Pause/.test(t))).toEqual(['New template', 'Pause'])
  })
})

describe('termsheets', () => {
  const buttons = () => texts().filter((t: string) => /^(Delete|Activate|New version|Save|Raise rent invoice|Upload document|New termsheet)$/.test(t)).sort()
  it.each([
    ['draft', [], []],
    ['draft', ['termsheets:update'], ['Save', 'Upload document']],
    ['draft', ['termsheets:delete', 'termsheets:activate'], ['Activate', 'Delete']],
    ['active', [], []],
    ['active', ['termsheets:new_version', 'list:create'], ['New version', 'Raise rent invoice']],
  ] as const)('%s with %s shows %s', async (status, granted, shown) => {
    api.getTermsheet = async () => termsheet({ status })
    await mount(TermsheetDetail, ['invoices-termsheets:view', ...granted.map(g => `invoices-${g}`)])
    expect(buttons()).toEqual(shown)
  })
  it('view only: the form cannot be edited', async () => {
    api.getTermsheet = async () => termsheet()
    await mount(TermsheetDetail, ['invoices-termsheets:view'])
    expect(w.findAll('textarea').every((t: any) => t.attributes('disabled') !== undefined)).toBe(true)
  })
  it('list', async () => {
    await mount(TermsheetList, ['invoices-termsheets:view'])
    expect(buttons()).toEqual([])
  })
})

describe('tax settings', () => {
  const buttons = () => texts().filter((t: string) => /^(Add tax setting|Make default|Edit|Delete)$/.test(t)).sort()
  it.each([
    [[], []], [['create'], ['Add tax setting']], [['update'], ['Edit', 'Make default']], [['delete'], ['Delete']],
  ])('%s shows %s', async (granted, shown) => {
    await mount(TaxSettings, ['invoices-tax-settings:view', ...granted.map(g => `invoices-tax-settings:${g}`)])
    expect(buttons()).toEqual(shown)
    expect(w.vm.columns.some((c: any) => c.key === 'actions')).toBe(granted.includes('update') || granted.includes('delete'))
  })
})

describe('canOpenInvoiceRoute', () => {
  it.each([
    ['/invoices', 'invoices-list:view'], ['/invoices/', 'invoices-list:view'], ['/invoices/abc', 'invoices-list:view'],
    ['/invoices/rent/new', 'invoices-list:create'], ['/invoices/consumption/new', 'invoices-list:create'],
    ['/invoices/recurring', 'invoices-recurring:view'], ['/invoices/recurring/t1', 'invoices-recurring:view'], ['/invoices/recurring/new/', 'invoices-recurring:create'],
    ['/invoices/termsheets', 'invoices-termsheets:view'], ['/invoices/termsheets/t1', 'invoices-termsheets:view'], ['/invoices/termsheets/new', 'invoices-termsheets:create'],
    ['/invoices/tax-settings', 'invoices-tax-settings:view'],
  ])('%s needs %s', (path, needed) => {
    expect(canOpenInvoiceRoute(path, [needed])).toBe(true)
    const without = ALL_PERMISSIONS.filter(p => p !== needed)
    expect(canOpenInvoiceRoute(path, without)).toBe(false)
  })
})

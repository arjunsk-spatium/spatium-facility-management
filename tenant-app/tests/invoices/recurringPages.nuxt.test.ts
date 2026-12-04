import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { message } from 'ant-design-vue'
import ListPage from '../../app/pages/invoices/recurring/index.vue'
import DetailPage from '../../app/pages/invoices/recurring/[id].vue'
import { ALL_PERMISSIONS, apiError, template } from './fixtures'

let permissions: string[] = ALL_PERMISSIONS

const m = vi.hoisted(() => ({
  listTemplates: vi.fn(), getTemplate: vi.fn(), getTemplateSchedule: vi.fn(), pauseTemplate: vi.fn(), resumeTemplate: vi.fn(),
  generateNow: vi.fn(), deleteTemplate: vi.fn(), listCategories: vi.fn(), getAllCompanies: vi.fn(),
}))
const { nav, route } = vi.hoisted(() => ({ nav: vi.fn(), route: { path: '/invoices/recurring/t1', query: {} as any, params: { id: 't1' }, meta: {} } }))
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => m }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => m }))
mockNuxtImport('useRoute', () => () => route)
mockNuxtImport('navigateTo', () => nav)

const run = (k: number, o = {}) => ({
  sequence_index: k, generation_date: '2099-04-01', period_from: '2099-04-01', period_to: '2099-06-30', state: 'upcoming',
  invoice_id: null, invoice_number: null, invoice_status: null, ...o,
})
let w: any
const mount = async (c: any) => {
  w = await mountSuspended(c, { global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { modules: ['invoices', 'configure'], permissions } } })] } })
  await flushPromises()
  return w
}
const has = (id: string) => w.find(`[data-testid="${id}"]`).exists()
beforeEach(() => {
  permissions = ALL_PERMISSIONS
  vi.restoreAllMocks(); vi.resetAllMocks()
  route.query = { qa: '1' }
  m.getAllCompanies.mockResolvedValue({ companies: [] })
  m.listCategories.mockResolvedValue([])
  m.listTemplates.mockResolvedValue({ count: 2, next: null, results: [
    template({ warnings: [{ code: 'TAX_SETTING_MISSING', message: 'No setting' }] }),
    template({ id: 't2', name: 'Done', status: 'completed', next_generation_date: null }),
  ] })
  m.getTemplate.mockResolvedValue(template({ next_sequence_index: 1, generated_count: 1 }))
  m.getTemplateSchedule.mockResolvedValue([
    run(0, { state: 'generated', generation_date: '2026-04-01', invoice_id: 'i9', invoice_number: 'DRAFT-9', invoice_status: 'draft' }),
    run(1, { state: 'due' }), run(2),
  ])
})
afterEach(() => { w?.unmount(); w = null; document.body.innerHTML = '' })

describe('template list', () => {
  it('shows warnings; completed templates cannot be paused or resumed', async () => {
    await mount(ListPage)
    expect(w.findAll('[aria-label="Warning"]')).toHaveLength(1)
    expect(w.findAll('button').filter((b: any) => /^(Pause|Resume)$/.test(b.text()))).toHaveLength(1)
    expect(w.text()).toContain('—')
  })
  it('pauses and reloads, also after an error', async () => {
    await mount(ListPage)
    m.pauseTemplate.mockRejectedValue(apiError('TEMPLATE_NOT_ACTIVE', 'Not active'))
    await w.vm.toggle(template())
    expect(m.pauseTemplate).toHaveBeenCalledWith('t1')
    expect(m.listTemplates).toHaveBeenCalledTimes(2)
  })
})

describe('template detail', () => {
  it('shows the schedule, linked to its drafts', async () => {
    await mount(DetailPage)
    expect(w.find('a[href="/invoices/i9"]').text()).toBe('DRAFT-9')
    // A future run is "Next", not "Due"
    expect(['Generated', 'Next', 'Upcoming'].filter(t => !w.text().includes(t))).toEqual([])
    expect(has('overdue')).toBe(false)
  })

  it('warns about tax settings and an overdue draft', async () => {
    m.getTemplate.mockResolvedValue(template({ next_generation_date: '2020-01-01', warnings: [{ code: 'TAX_SETTING_MISSING', message: 'No setting.' }] }))
    await mount(DetailPage)
    expect(w.find('[data-testid="warning"]').text()).toContain('Drafts will wait until a tax setting exists.')
    expect(w.find('a[href="/invoices/tax-settings?category=k1"]').exists()).toBe(true)
    expect(has('overdue')).toBe(true)
  })

  it('pauses; a paused template offers resume and no generate', async () => {
    m.pauseTemplate.mockResolvedValue(template({ status: 'paused' }))
    await mount(DetailPage)
    expect(has('generate-now')).toBe(true)
    await w.find('[data-testid="pause"]').trigger('click')
    await flushPromises()
    expect([has('pause'), has('resume'), has('generate-now')]).toEqual([false, true, false])
  })

  it('reloads when someone else changed it', async () => {
    m.resumeTemplate.mockRejectedValue(apiError('TEMPLATE_NOT_PAUSED', 'Not paused'))
    await mount(DetailPage)
    await w.vm.resume()
    expect(m.getTemplate).toHaveBeenCalledTimes(2)
    expect(has('invoice-error')).toBe(false)
  })

  it('generates ahead of schedule with the backend message and refreshes', async () => {
    const success = vi.spyOn(message, 'success')
    const msg = 'Draft for 01 Nov 2026 – 30 Nov 2026 generated ahead of schedule.'
    m.generateNow.mockResolvedValue({ template: template({ generated_count: 2, next_sequence_index: 2, status: 'completed' }), invoices: [{ id: 'i1' }], early: true, message: msg })
    await mount(DetailPage)
    await w.vm.generateNow()
    expect(success).toHaveBeenCalledWith(msg)
    expect(w.vm.template.status).toBe('completed')
    expect(m.getTemplateSchedule).toHaveBeenCalledTimes(2)
    expect(w.text()).not.toContain('No drafts generated')
  })

  it('a period that has not started is an info message, and nothing else changes', async () => {
    const info = vi.spyOn(message, 'info'), error = vi.spyOn(message, 'error')
    m.generateNow.mockRejectedValue(apiError('RECURRING_PERIOD_NOT_STARTED', 'The next period starts on 01 Jan 2027. You can generate its draft from then.'))
    await mount(DetailPage)
    await w.vm.generateNow()
    expect(info).toHaveBeenCalledWith('The next period starts on 01 Jan 2027. You can generate its draft from then.')
    expect(error).not.toHaveBeenCalled()
    expect(has('invoice-error')).toBe(false)
    expect([m.getTemplate.mock.calls.length, m.getTemplateSchedule.mock.calls.length]).toEqual([1, 1])
  })

  it.each(['TEMPLATE_NOT_ACTIVE', 'TEMPLATE_COMPLETED'])('%s is an error toast and reloads', async (code) => {
    const error = vi.spyOn(message, 'error')
    m.generateNow.mockRejectedValue(apiError(code, 'Resume the template before generating drafts.'))
    await mount(DetailPage)
    await w.vm.generateNow()
    expect(error).toHaveBeenCalledWith('Resume the template before generating drafts.')
    expect(m.getTemplate).toHaveBeenCalledTimes(2)
  })

  it('a draft that cannot be built shows the error alert with the Tax Settings link', async () => {
    m.getTemplate.mockResolvedValue(template())
    m.generateNow.mockRejectedValue(apiError('TAX_SETTING_MISSING', 'No tax setting for Cafeteria.', { details: { category_id: 'k1' } }))
    await mount(DetailPage)
    await w.vm.generateNow()
    await flushPromises()
    expect(has('invoice-error')).toBe(true)
    expect(w.find('[data-testid="invoice-error"]').text()).toContain('No tax setting for Cafeteria.')
    expect(w.find('[data-testid="invoice-error"] a[href^="/invoices/tax-settings"]').exists()).toBe(true)
  })

  it('Generate now is disabled with a hint until the next period starts', async () => {
    m.getTemplate.mockResolvedValue(template({ can_generate_now: false, next_period_from: '2027-01-01', next_period_to: '2027-03-31' }))
    await mount(DetailPage)
    expect(w.find('[data-testid="generate-now"]').attributes('disabled')).toBeDefined()
    expect(w.vm.generateHint).toBe('The next period starts on 1 Jan 2027.')
  })

  it('an enabled Generate now before its date explains that the draft is dated today', async () => {
    m.getTemplate.mockResolvedValue(template({ can_generate_now: true, next_generation_date: '2099-04-01', next_period_from: '2026-11-01', next_period_to: '2026-11-30' }))
    await mount(DetailPage)
    expect(w.find('[data-testid="generate-now"]').attributes('disabled')).toBeUndefined()
    expect(w.vm.generateHint).toBe('Creates the draft for 1 Nov 2026 – 30 Nov 2026 now, dated today.')
  })

  it('deletes and returns to the list', async () => {
    await mount(DetailPage)
    await w.vm.remove()
    expect(m.deleteTemplate).toHaveBeenCalledWith('t1')
    expect(nav).toHaveBeenCalledWith('/invoices/recurring')
  })

  it('explains a missing template', async () => {
    m.getTemplate.mockRejectedValue({ statusCode: 404, data: {} })
    await mount(DetailPage)
    expect(w.text()).toContain('was not found')
  })
})

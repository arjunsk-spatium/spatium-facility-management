import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { nextTick } from 'vue'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import Detail from '../../app/pages/invoices/termsheets/[id].vue'
import New from '../../app/pages/invoices/termsheets/new.vue'
import List from '../../app/pages/invoices/termsheets/index.vue'
import NewVersionModal from '../../components/invoices/termsheet/NewVersionModal.vue'
import TermsheetForm from '../../components/invoices/termsheet/TermsheetForm.vue'
import TermsheetDocuments from '../../components/invoices/termsheet/TermsheetDocuments.vue'
import DocumentUploadModal from '../../components/DocumentUploadModal.vue'
import SchedulePreviewTable from '../../components/invoices/termsheet/SchedulePreviewTable.vue'
import CompanyTermsheetsCard from '../../components/invoices/termsheet/CompanyTermsheetsCard.vue'
import { toTermsheetForm } from '../../composables/useTermsheetForm'
import { termsheet } from './termsheetFixtures'
import { ALL_PERMISSIONS } from './fixtures'

let permissions: string[] = ALL_PERMISSIONS
afterEach(() => { permissions = ALL_PERMISSIONS })

// Mounting whole forms is slow when the full suite runs in parallel
vi.setConfig({ testTimeout: 20000 })

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  route: { path: '/invoices/termsheets/t1', query: {} as any, meta: {}, params: { id: 't1' } },
  m: {
    listTermsheets: vi.fn(), getTermsheet: vi.fn(), createTermsheet: vi.fn(), updateTermsheet: vi.fn(), deleteTermsheet: vi.fn(),
    activateTermsheet: vi.fn(), newTermsheetVersion: vi.fn(), getSchedulePreview: vi.fn(), listBankAccounts: vi.fn(),
    listTermsheetDocuments: vi.fn(), uploadTermsheetDocument: vi.fn(),
    getAllCompanies: vi.fn(), getCompanyById: vi.fn(), getCompanyFacilities: vi.fn(),
  } as Record<string, any>,
}))
const { m, navigate, route } = h
mockNuxtImport('navigateTo', () => h.navigate)
mockNuxtImport('useRoute', () => () => h.route)
vi.mock('../../composables/invoiceService', async (orig) => ({ ...(await orig<any>()), useInvoiceService: () => h.m }))
vi.mock('../../composables/companyService', () => ({ useCompanyService: () => h.m }))

const schedule = { period_from: '2026-04-01', period_to: '2026-04-30', totals: { rent: '100000.00' }, grand_total: '100000.00', rows: [
  { charge_type: 'rent', period_from: '2026-04-01', period_to: '2026-04-30', days_billed: 30, days_in_month: 30, monthly_rate: '100000.00', slots: null, amount: '100000.00', item: 'Rent – Apr 2026' },
] }
const global = () => ({ plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { token: 't', user: {}, modules: ['invoices'], permissions } } })] })
const reject = (code: string, details = {}) => ({ statusCode: 400, data: { code, message: `${code} happened`, error: { type: 'BUSINESS_RULE', details } } })
const detail = async (t = termsheet()) => {
  m.getTermsheet.mockResolvedValue(t)
  const w = await mountSuspended(Detail, { global: global() })
  await flushPromises()
  return { w, vm: w.vm as any, has: (id: string) => w.find(`[data-testid="${id}"]`).exists() }
}

beforeEach(() => {
  vi.resetAllMocks()
  route.query = {}
  m.getSchedulePreview.mockResolvedValue(schedule)
  for (const k of ['listBankAccounts', 'listTermsheetDocuments']) m[k].mockResolvedValue([])
  m.getAllCompanies.mockResolvedValue({ companies: [{ id: 'c1', name: 'Acme' }] })
  m.getCompanyFacilities.mockResolvedValue([{ facility_id: 'f1', facility_name: 'HQ' }, { facility_id: 'f1', facility_name: 'HQ' }])
  m.listTermsheets.mockResolvedValue({ count: 1, next: null, previous: null, results: [termsheet({ status: 'active', is_locked: true })] })
})

describe('Termsheet detail', () => {
  it('draft: activate, delete, save', async () => {
    const { has } = await detail()
    expect(['activate', 'delete', 'save', 'new-version'].map(has)).toEqual([true, true, true, false])
  })

  it('opening a termsheet is not an unsaved change; activating needs a saved form', async () => {
    const { vm } = await detail()
    expect(vm.dirty).toBe(false)
    vm.form.notes = 'x'
    expect(vm.dirty).toBe(true)
  })

  it('saves the full charge set', async () => {
    const { vm } = await detail()
    m.updateTermsheet.mockResolvedValue(termsheet({ notes: 'x' }))
    vm.form.notes = 'x'
    await vm.save()
    const [id, body] = m.updateTermsheet.mock.calls[0]
    expect(id).toBe('t1')
    expect(body.charges).toHaveLength(2)
    expect(vm.dirty).toBe(false)
  })

  it('locked: only sends unlocked fields', async () => {
    const t = termsheet({ status: 'active', is_locked: true })
    const { vm, has } = await detail(t)
    expect(has('lock-alert')).toBe(true)
    m.updateTermsheet.mockResolvedValue(t)
    vm.form.notes = 'x'
    await vm.save()
    expect(m.updateTermsheet.mock.calls[0][1]).not.toHaveProperty('charges')
    expect(m.updateTermsheet.mock.calls[0][1]).not.toHaveProperty('rent_start_date')
  })

  it('TERMSHEET_LOCKED highlights fields and opens the new version modal', async () => {
    const { vm } = await detail(termsheet({ status: 'active' }))
    m.updateTermsheet.mockRejectedValue(reject('TERMSHEET_LOCKED', { fields: ['four_wheeler_slots'] }))
    vm.form.four_wheeler_slots = 12
    await vm.save()
    expect(vm.errors).toHaveProperty('four_wheeler_slots')
    expect(vm.versionOpen).toBe(true)
  })

  it.each(['superseded', 'expired'] as const)('%s is read-only', async (status) => {
    const { has } = await detail(termsheet({ status }))
    expect(['activate', 'delete', 'save', 'new-version'].some(has)).toBe(false)
  })

  it('activates, and links conflicts when it overlaps', async () => {
    const { w, vm } = await detail()
    m.activateTermsheet.mockRejectedValueOnce(reject('TERMSHEET_OVERLAP', { conflicting_ids: ['t9'] }))
    await vm.activate()
    await nextTick()
    expect(w.find('a[href="/invoices/termsheets/t9"]').exists()).toBe(true)
    m.activateTermsheet.mockResolvedValue(termsheet({ status: 'active' }))
    await vm.activate()
    expect(vm.termsheet.status).toBe('active')
    expect(vm.apiError).toBeNull()
  })

  it('deletes and opens the new draft version', async () => {
    const { vm } = await detail()
    await vm.remove()
    expect(m.deleteTermsheet).toHaveBeenCalledWith('t1')
    await vm.onVersionCreated(termsheet({ id: 't2', version: 2 }))
    expect(navigate).toHaveBeenLastCalledWith('/invoices/termsheets/t2')
  })

  it('shows a load error', async () => {
    m.getTermsheet.mockRejectedValue({ data: { message: 'Not found' } })
    const w = await mountSuspended(Detail, { global: global() })
    await flushPromises()
    expect(w.text()).toContain('Not found')
  })
})

describe('New version modal', () => {
  const open = async (t = termsheet({ status: 'active' })) => {
    const w = await mountSuspended(NewVersionModal, { props: { open: true, termsheet: t }, global: global() })
    return { w, vm: w.vm as any }
  }
  it('sends only changes and lets the backend copy charges', async () => {
    const { w, vm } = await open()
    Object.assign(vm.form, { rent_start_date: '2027-06-15', four_wheeler_slots: 12 })
    m.newTermsheetVersion.mockResolvedValue(termsheet({ id: 't2' }))
    await vm.create()
    expect(m.newTermsheetVersion).toHaveBeenCalledWith('t1', { rent_start_date: '2027-06-15', four_wheeler_slots: 12 })
    expect(w.emitted('created')).toHaveLength(1)
  })
  it('must start after the current version', async () => {
    const { vm } = await open()
    vm.form.rent_start_date = '2026-04-01'
    await vm.create()
    expect(vm.errors.rent_start_date).toContain('after')
    expect(m.newTermsheetVersion).not.toHaveBeenCalled()
  })
  it('new parking slots force a charge; edited charges keep the anchor', async () => {
    const { vm } = await open()
    vm.form.two_wheeler_slots = 5
    await nextTick()
    expect(vm.changeCharges).toBe(true)
    vm.form.rent_start_date = '2027-06-15'
    await nextTick()
    expect(vm.form.charges.parking_4w.slabs[0].from_date).toBe('2027-06-15')
    Object.assign(vm.form.charges.parking_2w, { base_amount: '300', escalation_percent: '5' })
    m.newTermsheetVersion.mockResolvedValue(termsheet())
    await vm.create()
    const body = m.newTermsheetVersion.mock.calls[0][1]
    expect(body.charges.map((c: any) => c.charge_type)).toEqual(['rent', 'parking_4w', 'parking_2w'])
    expect(body.charges[0].escalation_anchor_date).toBe('2026-04-01')
  })
})

describe('New termsheet', () => {
  it('prefills from the URL, creates and opens the draft', async () => {
    route.query = { company: 'c1', facility: 'f1' }
    const vm = (await mountSuspended(New, { global: global() })).vm as any
    vm.form.rent_start_date = '2026-04-01'
    m.createTermsheet.mockResolvedValue(termsheet())
    await vm.create()
    expect(m.createTermsheet).toHaveBeenCalledWith(expect.objectContaining({ company: 'c1', facility: 'f1', charges: [], rent_end_date: null }))
    expect(navigate).toHaveBeenCalledWith('/invoices/termsheets/t1')
  })
  it('does not submit an incomplete form', async () => {
    const vm = (await mountSuspended(New, { global: global() })).vm as any
    await vm.create()
    expect(m.createTermsheet).not.toHaveBeenCalled()
    expect(vm.errors).toHaveProperty('company')
  })
  it('puts slab errors on the right charge', async () => {
    route.query = { company: 'c1', facility: 'f1' }
    const vm = (await mountSuspended(New, { global: global() })).vm as any
    vm.form.rent_start_date = '2026-04-01'
    m.createTermsheet.mockRejectedValue(reject('SLAB_GAP_OR_OVERLAP', { charge_type: 'rent' }))
    await vm.create()
    expect(vm.errors.rent).toContain('SLAB_GAP_OR_OVERLAP')
  })
  it('changing the client clears the facility', async () => {
    const form = toTermsheetForm(termsheet())
    const w = await mountSuspended(TermsheetForm, { props: { form, errors: {} }, global: global() });
    (w.vm as any).setCompany('c2')
    expect(form).toMatchObject({ company: 'c2', facility: null })
  })
})

describe('Other termsheet screens', () => {
  it('list shows rent and filters from page 1', async () => {
    const w = await mountSuspended(List, { global: global() })
    await flushPromises()
    expect(w.text()).toContain('₹1,05,000.00')
    const vm = w.vm as any
    vm.page = 3
    vm.filters.status = 'active'
    await flushPromises()
    expect(m.listTermsheets).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'active', page: 1 }))
  })

  it('schedule preview shows totals, and errors instead of stale rows', async () => {
    const w = await mountSuspended(SchedulePreviewTable, { props: { termsheetId: 't1' } })
    await flushPromises()
    expect(w.text()).toContain('30/30')
    expect(w.find('[data-testid="schedule-totals"]').text()).toContain('Total: ₹1,00,000.00')
    m.getSchedulePreview.mockRejectedValue(reject('PERIOD_OUTSIDE_AGREEMENT'))
    await (w.vm as any).load()
    await nextTick()
    expect(w.text()).toContain('PERIOD_OUTSIDE_AGREEMENT happened')
    expect(w.find('[data-testid="schedule-totals"]').exists()).toBe(false)
  })

  it('company card separates active from history', async () => {
    m.listTermsheets.mockResolvedValue({ results: [termsheet({ id: 'a', status: 'active', version: 2 }), termsheet({ id: 'old', status: 'superseded' })] })
    const w = await mountSuspended(CompanyTermsheetsCard, { props: { companyId: 'c1' }, global: global() })
    await flushPromises()
    expect(m.listTermsheets).toHaveBeenCalledWith({ company: 'c1', page: 1, page_size: 100 })
    expect(w.find('a[href="/invoices/rent/new?termsheet=a"]').exists()).toBe(true)
    expect(w.find('a[href="/invoices/termsheets/old"]').exists()).toBe(false);
    (w.vm as any).toggle('f1')
    await nextTick()
    expect(w.find('a[href="/invoices/termsheets/old"]').exists()).toBe(true)
    expect(w.find('a[href="/invoices/rent/new?termsheet=old"]').exists()).toBe(false)
  })

  it('documents: only agreement types, checked when chosen, sent only on Upload', async () => {
    const w = await mountSuspended(TermsheetDocuments, { props: { termsheetId: 't1', companyId: 'c1', canUpload: true } })
    expect((w.vm as any).types.map((t: any) => t.value)).toEqual(['lease_deed', 'loi', 'term_sheet', 'service_agreement'])
    await w.find('[data-testid="upload-document"]').trigger('click')
    const modal = w.findComponent(DocumentUploadModal)
    expect(modal.props('open')).toBe(true)
    const vm = modal.vm as any
    vm.pick(new File(['x'], 'a.exe'))
    vm.pick({ name: 'big.pdf', size: 11 * 1024 * 1024 })
    expect(vm.selected).toBeNull()
    const ok = new File(['x'], 'lease.PDF')
    expect(vm.pick(ok)).toBe(false)
    expect(m.uploadTermsheetDocument).not.toHaveBeenCalled()
    await vm.submit()
    expect(m.uploadTermsheetDocument).toHaveBeenCalledWith('c1', 't1', 'lease_deed', ok)
    expect(modal.props('open')).toBe(false)
  })
})

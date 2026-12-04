import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import { Modal, message } from 'ant-design-vue'
import DoorSystemCard from '../../components/companies/DoorSystemCard.vue'
import DoorFormDrawer from '../../components/companies/DoorFormDrawer.vue'
import DoorUnlockLog from '../../components/companies/DoorUnlockLog.vue'
import DoorsPage from '../../app/pages/companies/doors/index.vue'

vi.setConfig({ testTimeout: 20000 })

const m = vi.hoisted(() => ({
  getDoorCredentials: vi.fn(), saveDoorCredential: vi.fn(), testDoorCredential: vi.fn(), deleteFacilityDoorCredential: vi.fn(),
  listDoors: vi.fn(), createDoor: vi.fn(), updateDoor: vi.fn(), deleteDoor: vi.fn(), listDoorLogs: vi.fn(),
  getCompanyFacilities: vi.fn(), getAllCompanies: vi.fn(), getAllFacilities: vi.fn(), getTowers: vi.fn(), getFloors: vi.fn(), getWings: vi.fn(),
}))
vi.mock('../../composables/doorAccessService', async (orig) => ({ ...(await orig<any>()), useDoorAccessService: () => m }))
vi.mock('../../composables/companyService', async (orig) => ({ ...(await orig<any>()), useCompanyService: () => m }))
vi.mock('../../composables/facilityService', async (orig) => ({ ...(await orig<any>()), useFacilityService: () => m }))

const ALL = ['view', 'create', 'update', 'delete'].map(a => `companies-door-access:${a}`)
const credential = (o = {}) => ({ id: 'c1', provider_name: 'spintly', masked_client_id: '****7788', client_secret_set: true, api_base_url: '', token_url: '', is_active: true, last_verified_at: '2026-12-04T09:12:00Z', ...o })
const door = (o = {}) => ({ id: 'd1', company: 'co1', company_name: 'Acme', facility_id: 'f1', facility_name: 'HQ', tower_id: null, tower_name: null, floor_id: null, floor_name: null, wing_id: null, wing_name: null, name: 'Main entrance', organization_id: 'org-1', access_point_id: 'ap-1', door_opening_timeout: 5, is_active: true, active_access_count: 12, created_at: '', updated_at: '', ...o })
const apiError = (code: string, msg: string, error: any = {}) => ({ statusCode: 400, data: { success: false, code, message: msg, error } })
const page = (results: any[]) => ({ count: results.length, next: null, previous: null, results })

let w: any
const mount = async (c: any, permissions = ALL, props: any = {}) => {
  w = await mountSuspended(c, { props, global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { auth: { permissions } } })] } })
  await flushPromises()
  return w
}
const has = (id: string) => w.find(`[data-testid="${id}"]`).exists()
let confirmed: any[] = []
const answer = (ok: boolean) => vi.spyOn(Modal, 'confirm').mockImplementation(((o: any) => { confirmed.push(o); ok ? o.onOk() : o.onCancel() }) as any)

beforeEach(() => {
  vi.resetAllMocks()
  confirmed = []
  vi.spyOn(message, 'success').mockImplementation((() => {}) as any)
  vi.spyOn(message, 'error').mockImplementation((() => {}) as any)
  m.getDoorCredentials.mockResolvedValue({ default: credential(), facilities: [{ facility_id: 'f1', facility_name: 'HQ', credential: null, uses: 'company_default', ready: true, active_door_count: 1 }] })
  m.listDoors.mockResolvedValue(page([door()]))
  m.listDoorLogs.mockResolvedValue(page([]))
  m.getAllCompanies.mockResolvedValue({ companies: [{ id: 'co1', name: 'Acme' }] })
  m.getAllFacilities.mockResolvedValue({ facilities: [{ id: 'f1', name: 'HQ' }] })
  m.getCompanyFacilities.mockResolvedValue([{ company: 'co1', facility_id: 'f1', facility_name: 'HQ' }, { company: 'co1', facility_id: 'f1', facility_name: 'HQ', tower_id: 't1' }])
  for (const k of ['getTowers', 'getFloors', 'getWings'] as const) m[k].mockResolvedValue([])
})
afterEach(() => { w?.unmount(); vi.restoreAllMocks(); document.body.innerHTML = '' })

describe('Door system card', () => {
  const props = { companyId: 'co1', companyName: 'Acme' }
  const fac = (o: any = {}) => ({ facility_id: 'f1', facility_name: 'Spatium Iconic', credential: null, uses: 'company_default', ready: true, active_door_count: 3, ...o })
  const own = (o = {}) => credential({ id: 'c2', facility_id: 'f2', masked_client_id: '****4455', last_verified_at: null, ...o })
  const card = (o: any = {}) => ({
    default: credential(),
    facilities: [
      fac(),
      fac({ facility_id: 'f2', facility_name: 'Annex Tower', credential: own(), uses: 'facility', active_door_count: 1 }),
      fac({ facility_id: 'f3', facility_name: 'Tech Park', uses: 'none', ready: false, active_door_count: 0 }),
    ],
    ...o,
  })
  const row = (id: string) => w.find(`[data-testid="door-facility-${id}"]`)
  const f2 = () => w.vm.facilities.find((f: any) => f.facility_id === 'f2')
  beforeEach(() => m.getDoorCredentials.mockResolvedValue(card()))

  it('loads the whole card with one call: the default and one row per facility', async () => {
    await mount(DoorSystemCard, ALL, props)
    expect(m.getDoorCredentials).toHaveBeenCalledTimes(1)
    expect(m.getDoorCredentials).toHaveBeenCalledWith('co1')
    expect(w.find('[data-testid="door-default"]').text()).toContain('****7788')
    expect(row('f1').text()).toContain('Company default')
    expect(row('f1').text()).toContain('3 doors')
    expect(row('f2').text()).toContain('****4455')
    expect(row('f2').text()).toContain('1 door')
    expect(row('f3').text()).toContain('No credential')
    expect(row('f1').find('[data-testid="door-facility-ready"]').text()).toBe('Ready')
    expect(row('f3').find('[data-testid="door-facility-ready"]').text()).toBe('Not ready')
  })

  it.each([
    [{ is_active: false }, 'Off'], [{ last_verified_at: null }, 'Not verified'], [{}, 'Verified on'],
  ])('default status %j shows %s, with the masked client ID and "Secret Saved"', async (o, label) => {
    m.getDoorCredentials.mockResolvedValue(card({ default: credential(o) }))
    await mount(DoorSystemCard, ALL, props)
    expect(w.find('[data-testid="door-status"]').text()).toContain(label)
    expect(w.text()).toContain('Secret Saved')
  })

  it('a facility credential that is off shows "Not ready" even with the default on', async () => {
    m.getDoorCredentials.mockResolvedValue(card({ facilities: [fac({ facility_id: 'f2', facility_name: 'Annex Tower', credential: own({ is_active: false }), uses: 'facility', ready: false })] }))
    await mount(DoorSystemCard, ALL, props)
    expect(row('f2').text()).toContain('Off')
    expect(row('f2').text()).toContain('Not ready')
  })

  it('no default: "No company default" and Connect, which needs create', async () => {
    m.getDoorCredentials.mockResolvedValue(card({ default: null }))
    await mount(DoorSystemCard, ALL, props)
    expect(w.find('[data-testid="door-not-connected"]').text()).toContain('No company default')
    expect(has('door-connect')).toBe(true)
    w.unmount()
    await mount(DoorSystemCard, ['companies-door-access:view', 'companies-door-access:update'], props)
    expect(has('door-connect')).toBe(false)
  })

  it('row buttons: "Use own credential" / "Add credential", or Edit / Test / Remove; the default has no Remove', async () => {
    await mount(DoorSystemCard, ALL, props)
    expect(row('f1').find('[data-testid="facility-add"]').text()).toBe('Use own credential')
    expect(row('f3').find('[data-testid="facility-add"]').text()).toBe('Add credential')
    expect(['facility-edit', 'facility-test', 'facility-remove'].map(id => row('f2').find(`[data-testid="${id}"]`).exists())).toEqual([true, true, true])
    expect(w.find('[data-testid="door-default"]').text()).not.toContain('Remove')
  })

  it('view only: no buttons at all', async () => {
    await mount(DoorSystemCard, ['companies-door-access:view'], props)
    for (const id of ['door-edit', 'door-test', 'door-connect', 'facility-add', 'facility-edit', 'facility-test', 'facility-remove']) expect(has(id)).toBe(false)
  })

  it('Remove needs delete; Test needs create or update', async () => {
    await mount(DoorSystemCard, ['companies-door-access:view', 'companies-door-access:update'], props)
    expect([has('facility-edit'), has('facility-test'), has('facility-remove'), has('facility-add')]).toEqual([true, true, false, false])
  })

  it('edit the default without a secret keeps the saved one, then reloads the card', async () => {
    m.saveDoorCredential.mockResolvedValue({ code: 'DOOR_CREDENTIAL_SAVED', message: 'Saved.', data: credential() })
    await mount(DoorSystemCard, ALL, props)
    w.vm.openForm(null)
    expect([w.vm.form.client_id, w.vm.form.client_secret]).toEqual(['', ''])
    w.vm.form.token_url = 'https://token'
    await w.vm.submit()
    expect(m.saveDoorCredential).toHaveBeenCalledWith('co1', { token_url: 'https://token' }, null)
    expect(m.getDoorCredentials).toHaveBeenCalledTimes(2)
  })

  it('add a facility credential: needs client ID and secret, saved to that facility, titled with its name', async () => {
    m.saveDoorCredential.mockResolvedValue({ code: 'DOOR_CREDENTIAL_SAVED', message: 'Saved.', data: own({ facility_id: 'f1', is_active: false }) })
    await mount(DoorSystemCard, ALL, props)
    w.vm.openForm(w.vm.facilities[0])
    await flushPromises()
    expect(document.body.textContent).toContain('Door credential for Spatium Iconic')
    expect(document.body.textContent).toContain('Doors in Spatium Iconic will use this instead of the company default.')
    await w.vm.submit()
    expect(Object.keys(w.vm.fieldErrors)).toEqual(['client_id', 'client_secret'])
    Object.assign(w.vm.form, { client_id: 'abc', client_secret: 's3cret' })
    await w.vm.submit()
    expect(m.saveDoorCredential).toHaveBeenCalledWith('co1', { client_id: 'abc', client_secret: 's3cret', is_active: true }, 'f1')
    expect(w.vm.form.client_secret).toBe('')
  })

  it('a new secret offers a test of the same credential, and the card reloads after it', async () => {
    answer(true)
    m.saveDoorCredential.mockResolvedValue({ code: 'DOOR_CREDENTIAL_SAVED', message: 'Saved.', data: own() })
    m.testDoorCredential.mockResolvedValue({ code: 'CREDENTIAL_OK', message: 'Connection works.', data: own() })
    await mount(DoorSystemCard, ALL, props)
    w.vm.openForm(f2())
    w.vm.form.client_secret = 'n3w'
    await w.vm.submit()
    await flushPromises()
    expect(m.saveDoorCredential).toHaveBeenCalledWith('co1', { client_secret: 'n3w' }, 'f2')
    expect(confirmed[0].title).toBe('Test the connection now?')
    expect(m.testDoorCredential).toHaveBeenCalledWith('co1', 'f2')
    expect(m.getDoorCredentials).toHaveBeenCalledTimes(3)
  })

  it('turning off asks first, with the doc wording for the default and for a facility', async () => {
    answer(false)
    await mount(DoorSystemCard, ALL, props)
    w.vm.openForm(null)
    w.vm.form.is_active = false
    await w.vm.submit()
    expect(confirmed[0].content).toBe("Employees of Acme won't be able to unlock doors in facilities that use the company default until you turn this back on.")
    w.vm.openForm(f2())
    w.vm.form.is_active = false
    await w.vm.submit()
    expect(confirmed[1].content).toBe("Employees won't be able to unlock doors in Annex Tower until you turn this back on. They won't fall back to the company default; remove this credential instead if that's what you want.")
    expect(m.saveDoorCredential).not.toHaveBeenCalled()
  })

  it('remove: the wording depends on an active default; DELETE, then reload', async () => {
    m.deleteFacilityDoorCredential.mockResolvedValue({ code: 'DOOR_CREDENTIAL_DELETED', message: 'Removed.', data: null })
    answer(true)
    await mount(DoorSystemCard, ALL, props)
    await w.vm.remove(f2())
    expect(confirmed[0].content).toBe('Doors in Annex Tower will use the company default credential.')
    expect(m.deleteFacilityDoorCredential).toHaveBeenCalledWith('co1', 'f2')
    expect(m.getDoorCredentials).toHaveBeenCalledTimes(2)
    w.vm.defaultCredential = credential({ is_active: false })
    await w.vm.remove(f2())
    expect(confirmed[1].content).toBe("Doors in Annex Tower won't be able to unlock until you add a credential again.")
  })

  it('cancelling remove deletes nothing', async () => {
    answer(false)
    await mount(DoorSystemCard, ALL, props)
    await w.vm.remove(f2())
    expect(m.deleteFacilityDoorCredential).not.toHaveBeenCalled()
  })

  it.each([
    ['CREDENTIAL_NOT_FOUND', 404, 'This facility has no credential of its own.'],
    ['FACILITY_NOT_MAPPED', 404, 'This facility is not mapped to the company.'],
  ])('remove with %s shows the message and reloads', async (code, statusCode, msg) => {
    m.deleteFacilityDoorCredential.mockRejectedValue({ statusCode, data: { code, message: msg } })
    answer(true)
    await mount(DoorSystemCard, ALL, props)
    await w.vm.remove(f2())
    expect(message.error).toHaveBeenCalledWith(msg)
    expect(m.getDoorCredentials).toHaveBeenCalledTimes(2)
  })

  it('save with FACILITY_NOT_MAPPED closes the form, shows the message and reloads', async () => {
    m.saveDoorCredential.mockRejectedValue({ statusCode: 404, data: { code: 'FACILITY_NOT_MAPPED', message: 'This facility is not mapped to the company.' } })
    await mount(DoorSystemCard, ALL, props)
    w.vm.openForm(w.vm.facilities[0])
    Object.assign(w.vm.form, { client_id: 'a', client_secret: 'b' })
    await w.vm.submit()
    expect(message.error).toHaveBeenCalledWith('This facility is not mapped to the company.')
    expect(m.getDoorCredentials).toHaveBeenCalledTimes(2)
  })

  it('backend field errors land on the field', async () => {
    m.saveDoorCredential.mockRejectedValue(apiError('VALIDATION_ERROR', 'client_id: Too long.', { fields: { client_id: [{ code: 'MAX', message: 'Too long.' }] } }))
    await mount(DoorSystemCard, ALL, props)
    w.vm.openForm(null)
    w.vm.form.client_id = 'x'
    await w.vm.submit()
    expect(w.vm.fieldErrors).toEqual({ client_id: 'Too long.' })
  })

  it.each([
    ['CREDENTIAL_INVALID', "Couldn't get a token with these credentials. Check the client ID and secret."],
    ['CREDENTIAL_NOT_CONFIGURED', "Save this facility's door credential first."],
  ])('a failed facility test (%s) shows the message, tests only that facility, and reloads', async (code, msg) => {
    m.testDoorCredential.mockRejectedValue(apiError(code, msg))
    await mount(DoorSystemCard, ALL, props)
    await w.vm.test(f2())
    expect(m.testDoorCredential).toHaveBeenCalledWith('co1', 'f2')
    expect(message.error).toHaveBeenCalledWith(msg)
    expect(m.getDoorCredentials).toHaveBeenCalledTimes(2)
  })
})

describe('Doors page', () => {
  it('lists doors with location and count; buttons follow the permissions', async () => {
    await mount(DoorsPage)
    expect(w.text()).toContain('Main entrance')
    expect(w.text()).toContain('Acme')
    expect([has('add-door'), has('edit-door'), has('toggle-door'), has('delete-door')]).toEqual([true, true, true, true])
    w.unmount()
    await mount(DoorsPage, ['companies-door-access:view'])
    expect([has('add-door'), has('edit-door'), has('toggle-door'), has('delete-door')]).toEqual([false, false, false, false])
  })

  it('filters by status', async () => {
    await mount(DoorsPage)
    w.vm.filters.status = 'off'
    w.vm.reload()
    expect(m.listDoors).toHaveBeenLastCalledWith(expect.objectContaining({ is_active: false, page: 1 }))
  })

  it('turning off confirms with the count and the doc wording', async () => {
    answer(true)
    m.updateDoor.mockResolvedValue({ code: 'COMPANY_DOOR_UPDATED', message: 'Updated.', data: door({ is_active: false }) })
    await mount(DoorsPage)
    await w.vm.toggle(door())
    expect(confirmed[0].title).toBe('Turn off "Main entrance"?')
    expect(confirmed[0].content).toBe("The 12 people who can open it will lose access. Turning it back on won't restore their access; the company's SPOC will have to give it again.")
    expect(m.updateDoor).toHaveBeenCalledWith('d1', { is_active: false })
  })

  it('turning on needs no confirmation; its refusal is shown', async () => {
    const confirm = answer(true)
    m.updateDoor.mockRejectedValue(apiError('CREDENTIAL_NOT_CONFIGURED', "Save the company's door credential first."))
    await mount(DoorsPage)
    await w.vm.toggle(door({ is_active: false }))
    expect(confirm).not.toHaveBeenCalled()
    expect(m.updateDoor).toHaveBeenCalledWith('d1', { is_active: true })
    expect(message.error).toHaveBeenCalledWith("Save the company's door credential first.")
  })

  it('delete confirms; a door already gone reloads the list', async () => {
    answer(true)
    m.deleteDoor.mockRejectedValue({ statusCode: 404, data: { code: 'DOOR_NOT_FOUND', message: 'Door not found.' } })
    await mount(DoorsPage)
    await w.vm.remove(door())
    expect(confirmed[0].title).toBe('Delete "Main entrance"?')
    expect(m.listDoors).toHaveBeenCalledTimes(2)
  })
})

describe('Door drawer', () => {
  const companies = [{ value: 'co1', label: 'Acme' }]

  it('create: only facilities mapped to the company, once each; a facility that is not ready blocks saving', async () => {
    m.getDoorCredentials.mockResolvedValue({ default: null, facilities: [
      { facility_id: 'f1', facility_name: 'HQ', credential: null, uses: 'none', ready: false, active_door_count: 0 },
      { facility_id: 'f2', facility_name: 'Annex', credential: credential(), uses: 'facility', ready: true, active_door_count: 0 },
    ] })
    await mount(DoorFormDrawer, ALL, { open: true, door: null, companies })
    w.vm.form.company = 'co1'   // v-model sets it before @change
    w.vm.onCompanyChange('co1')
    await flushPromises()
    expect(m.getCompanyFacilities).toHaveBeenCalledWith('co1')
    expect(m.getDoorCredentials).toHaveBeenCalledWith('co1')
    expect(w.vm.credentialMissing).toBe(false)   // nothing picked yet
    w.vm.form.facility_id = 'f1'
    await flushPromises()
    expect(w.vm.credentialMissing).toBe(true)
    expect(document.body.textContent).toContain('Connect the door system for this facility first')
    expect(document.body.querySelector('[data-testid="door-credential-missing"] a')!.getAttribute('href')).toBe('/companies/co1')
    w.vm.form.facility_id = 'f2'
    await flushPromises()
    expect(w.vm.credentialMissing).toBe(false)
  })

  it('edit: a not-ready facility is checked only when the door moves to it', async () => {
    m.getDoorCredentials.mockResolvedValue({ default: null, facilities: [
      { facility_id: 'f1', facility_name: 'HQ', credential: null, uses: 'none', ready: false, active_door_count: 1 },
      { facility_id: 'f3', facility_name: 'Park', credential: null, uses: 'none', ready: false, active_door_count: 0 },
    ] })
    await mount(DoorFormDrawer, ALL, { open: true, door: door(), companies })
    expect(w.vm.credentialMissing).toBe(false)
    w.vm.form.facility_id = 'f3'
    await flushPromises()
    expect(w.vm.credentialMissing).toBe(true)
  })

  it('changing the facility clears tower, floor and wing', async () => {
    await mount(DoorFormDrawer, ALL, { open: true, door: null, companies, defaultCompanyId: 'co1' })
    Object.assign(w.vm.form, { facility_id: 'f1', tower_id: 't1', floor_id: 'fl1', wing_id: 'w1' })
    w.vm.onFacilityChange('f2')
    expect([w.vm.form.tower_id, w.vm.form.floor_id, w.vm.form.wing_id]).toEqual([undefined, undefined, undefined])
    expect(m.getTowers).toHaveBeenCalledWith('f2')
  })

  it.each([
    ['FACILITY_NOT_MAPPED', {}, 'facility_id'],
    ['ACCESS_POINT_IN_USE', {}, 'access_point_id'],
    ['INVALID_LOCATION', { details: { field: 'tower_id' } }, 'tower_id'],
  ])('%s is shown on %s', async (code, error, field) => {
    m.createDoor.mockRejectedValue(apiError(code, 'Not allowed here.', error))
    await mount(DoorFormDrawer, ALL, { open: true, door: null, companies, defaultCompanyId: 'co1' })
    Object.assign(w.vm.form, { facility_id: 'f1', name: 'Gate', organization_id: 'org-1', access_point_id: 'ap-1' })
    await w.vm.submit()
    expect(w.vm.fieldErrors).toEqual({ [field]: 'Not allowed here.' })
    expect(w.vm.formError).toBe('')
  })

  it('create leaves out empty location parts', async () => {
    m.createDoor.mockResolvedValue({ code: 'COMPANY_DOOR_CREATED', message: 'Created.', data: door() })
    await mount(DoorFormDrawer, ALL, { open: true, door: null, companies, defaultCompanyId: 'co1' })
    Object.assign(w.vm.form, { facility_id: 'f1', name: ' Gate ', organization_id: 'org-1', access_point_id: 'ap-1' })
    await w.vm.submit()
    expect(m.createDoor).toHaveBeenCalledWith({ company: 'co1', facility_id: 'f1', name: 'Gate', organization_id: 'org-1', access_point_id: 'ap-1', door_opening_timeout: 5 })
    expect(w.emitted('saved')).toBeTruthy()
  })

  it('edit: company is read-only and only changed fields are sent', async () => {
    m.updateDoor.mockResolvedValue({ code: 'COMPANY_DOOR_UPDATED', message: 'Updated.', data: door() })
    await mount(DoorFormDrawer, ALL, { open: true, door: door(), companies })
    expect(document.body.querySelector('[data-testid="door-company-readonly"]')).not.toBeNull()
    w.vm.form.door_opening_timeout = 8
    await w.vm.submit()
    expect(m.updateDoor).toHaveBeenCalledWith('d1', { door_opening_timeout: 8 })
  })

  it('checks the opening time and required fields before sending', async () => {
    await mount(DoorFormDrawer, ALL, { open: true, door: null, companies, defaultCompanyId: 'co1' })
    w.vm.form.door_opening_timeout = 61
    await w.vm.submit()
    expect(Object.keys(w.vm.fieldErrors).sort()).toEqual(['access_point_id', 'door_opening_timeout', 'facility_id', 'name', 'organization_id'])
    expect(m.createDoor).not.toHaveBeenCalled()
  })
})

describe('Unlock log', () => {
  const log = (o = {}) => ({ id: 'l1', request_id: '641b171e-df5c-4810-a191-9162a3df841f', created_at: '2026-12-04T09:40:11Z', status: 'failure', error_message: 'Door offline', company_id: 'co1', door_id: 'd1', door_name: 'Main entrance', user_id: 'u1', user_name: 'Priya Sharma', ip_address: '203.0.113.7', ...o })

  it('lists rows with a short reference and filters the loaded rows by it', async () => {
    m.listDoorLogs.mockResolvedValue(page([log(), log({ id: 'l2', request_id: 'aaaa1111-0000', status: 'success', error_message: null })]))
    await mount(DoorUnlockLog, ALL, { companies: [] })
    expect(w.text()).toContain('641b171e')
    expect(w.text()).not.toContain('641b171e-df5c')
    w.vm.refSearch = '641B171E'
    expect(w.vm.shown.map((r: any) => r.id)).toEqual(['l1'])
  })

  it('sends the filters and date range', async () => {
    await mount(DoorUnlockLog, ALL, { companies: [], companyId: 'co1' })
    Object.assign(w.vm.filters, { door_id: 'd1', status: 'failure' })
    w.vm.range = ['2026-12-01', '2026-12-04']
    w.vm.reload()
    expect(m.listDoorLogs).toHaveBeenLastCalledWith({ company_id: 'co1', door_id: 'd1', status: 'failure', from: '2026-12-01', to: '2026-12-04', page: 1, page_size: 10 })
  })

  it('a bad filter shows the backend message', async () => {
    m.listDoorLogs.mockRejectedValue(apiError('INVALID_INPUT', 'Invalid date.'))
    await mount(DoorUnlockLog, ALL, { companies: [] })
    expect(w.text()).toContain('Invalid date.')
  })
})

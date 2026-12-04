import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  MAX_GRANT, buildCredentialPayload, canHaveDoorAccess, changedDoorFields, doorLocation, doorPermissions, toDoorError, useDoorAccessService,
  type CompanyDoor, type DoorCredential,
} from '../../composables/doorAccessService'

const B = '/api/portal/companies'
const mockFetch = vi.fn()
const reply = (body: any, status = 200) =>
  mockFetch.mockImplementation(async () => ({ ok: status < 400, status, json: async () => body }))

const last = () => {
  const [url, init] = mockFetch.mock.calls.at(-1)!
  const u = new URL(url, 'http://x')
  return { path: u.pathname, query: Object.fromEntries(u.searchParams), method: init.method, body: init.body ? JSON.parse(init.body) : undefined }
}

const credential = (o: Partial<DoorCredential> = {}): DoorCredential => ({
  id: 'c1', provider_name: 'spintly', masked_client_id: '****7788', client_secret_set: true,
  api_base_url: '', token_url: '', is_active: true, last_verified_at: null, ...o,
})
const door = (o: Partial<CompanyDoor> = {}): CompanyDoor => ({
  id: 'd1', company: 'co1', company_name: 'Acme', facility_id: 'f1', facility_name: 'HQ', tower_id: 't1', tower_name: 'Tower A',
  floor_id: null, floor_name: null, wing_id: null, wing_name: null, name: 'Main entrance', organization_id: 'org-1',
  access_point_id: 'ap-1', door_opening_timeout: 5, is_active: true, active_access_count: 12, created_at: '', updated_at: '', ...o,
})

describe('doorAccessService API', () => {
  beforeEach(() => {
    mockFetch.mockReset()
    reply({ success: true, code: 'OK', message: 'Done.', data: { ok: 1 } })
    vi.stubGlobal('fetch', mockFetch)
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  })
  afterEach(() => vi.unstubAllGlobals())

  const s = () => useDoorAccessService() as any
  it.each([
    ['saveDoorCredential', ['co1', { client_id: 'abc', client_secret: 's3cret' }], 'PUT', `${B}/co1/door-credential/`, { client_id: 'abc', client_secret: 's3cret' }],
    ['testDoorCredential', ['co1'], 'POST', `${B}/co1/door-credential/test/`, undefined],
    ['saveDoorCredential', ['co1', { is_active: false }, 'f2'], 'PUT', `${B}/co1/facilities/f2/door-credential/`, { is_active: false }],
    ['testDoorCredential', ['co1', 'f2'], 'POST', `${B}/co1/facilities/f2/door-credential/test/`, undefined],
    ['deleteFacilityDoorCredential', ['co1', 'f2'], 'DELETE', `${B}/co1/facilities/f2/door-credential/`, undefined],
    ['createDoor', [{ name: 'Gate' }], 'POST', `${B}/doors/`, { name: 'Gate' }],
    ['updateDoor', ['d1', { is_active: false }], 'PATCH', `${B}/doors/d1/`, { is_active: false }],
    ['deleteDoor', ['d1'], 'DELETE', `${B}/doors/d1/`, undefined],
  ] as const)('%s calls %s %s', async (fn, args, method, path, body) => {
    const res = await s()[fn](...args)
    expect(last()).toEqual({ path, query: {}, method, body })
    expect(res).toEqual({ code: 'OK', message: 'Done.', data: { ok: 1 } })
  })

  it('a company without a credential gives null', async () => {
    reply({ success: true, code: 'DOOR_CREDENTIAL', message: '', data: null })
    expect(await s().getDoorCredential('co1')).toBeNull()
    expect(last()).toMatchObject({ path: `${B}/co1/door-credential/`, method: 'GET' })
  })

  it('loads the whole card from door-credentials/ (plural); missing parts become null / []', async () => {
    const data = { default: null, facilities: [{ facility_id: 'f1', facility_name: 'HQ', credential: null, uses: 'none', ready: false, active_door_count: 0 }] }
    reply({ success: true, code: 'DOOR_CREDENTIALS', message: '', data })
    expect(await s().getDoorCredentials('co1')).toEqual(data)
    expect(last()).toEqual({ path: `${B}/co1/door-credentials/`, query: {}, method: 'GET', body: undefined })
    reply({ success: true, data: null })
    expect(await s().getDoorCredentials('co1')).toEqual({ default: null, facilities: [] })
  })

  it("reads one facility's own credential", async () => {
    reply({ success: true, data: null })
    expect(await s().getDoorCredential('co1', 'f2')).toBeNull()
    expect(last()).toMatchObject({ path: `${B}/co1/facilities/f2/door-credential/`, method: 'GET' })
  })

  it('lists doors and logs with filters and paging (page size at most 100)', async () => {
    reply({ success: true, data: { count: 0, next: null, previous: null, results: [] } })
    await s().listDoors({ company_id: 'co1', is_active: false, page_size: 500 })
    expect(last()).toMatchObject({ path: `${B}/doors/`, query: { company_id: 'co1', is_active: 'false', page: '1', page_size: '100' } })
    await s().listDoorLogs({ door_id: 'd1', status: 'failure', from: '2026-12-01', to: '2026-12-04' })
    expect(last()).toMatchObject({ path: `${B}/door-logs/`, query: { door_id: 'd1', status: 'failure', from: '2026-12-01', to: '2026-12-04', page: '1', page_size: '10' } })
  })

  it('a refused request keeps the envelope for toDoorError', async () => {
    reply({ success: false, code: 'CREDENTIAL_INVALID', message: "Couldn't get a token with these credentials. Check the client ID and secret." }, 400)
    const err = await s().testDoorCredential('co1').catch((e: any) => e)
    expect(toDoorError(err)).toMatchObject({ status: 400, code: 'CREDENTIAL_INVALID', message: "Couldn't get a token with these credentials. Check the client ID and secret.", fields: {} })
  })
})

describe('doorAccessService SPOC API', () => {
  const C = '/api/portal/client'
  beforeEach(() => {
    mockFetch.mockReset()
    reply({ success: true, code: 'OK', message: 'Done.', data: { ok: 1 } })
    vi.stubGlobal('fetch', mockFetch)
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  })
  afterEach(() => vi.unstubAllGlobals())
  const s = () => useDoorAccessService() as any

  it('remove access is DELETE with a JSON body', async () => {
    await s().revokeDoorAccess('d1', ['u1', 'u2'])
    expect(last()).toEqual({ path: `${C}/doors/d1/access/`, query: {}, method: 'DELETE', body: { user_ids: ['u1', 'u2'] } })
    expect(mockFetch.mock.calls.at(-1)![1].headers['Content-Type']).toBe('application/json')
  })

  it('give access sends valid_until only when set', async () => {
    await s().grantDoorAccess('d1', ['u1'])
    expect(last()).toEqual({ path: `${C}/doors/d1/access/`, query: {}, method: 'POST', body: { user_ids: ['u1'] } })
    await s().grantDoorAccess('d1', ['u1'], '2026-12-31T18:30:00.000Z')
    expect(last().body).toEqual({ user_ids: ['u1'], valid_until: '2026-12-31T18:30:00.000Z' })
  })

  it("PUT replaces the employee's doors; [] removes them all", async () => {
    await s().setEmployeeDoors('u1', [])
    expect(last()).toEqual({ path: `${C}/employees/u1/doors/`, query: {}, method: 'PUT', body: { door_ids: [] } })
  })

  it('SPOC lists send no tenant or company ID and accept one page or a bare array', async () => {
    reply({ success: true, data: { count: 1, next: null, previous: null, results: [{ id: 'd1' }] } })
    expect(await s().listClientDoors()).toEqual([{ id: 'd1' }])
    expect(last()).toEqual({ path: `${C}/doors/`, query: {}, method: 'GET', body: undefined })
    reply({ success: true, data: [{ user_id: 'u1' }] })
    expect(await s().listDoorAccess('d1')).toEqual([{ user_id: 'u1' }])
    expect(last().path).toBe(`${C}/doors/d1/access/`)
    expect(await s().getEmployeeDoors('u1')).toEqual([{ user_id: 'u1' }])
    expect(last()).toEqual({ path: `${C}/employees/u1/doors/`, query: {}, method: 'GET', body: undefined })
    for (const [, init] of mockFetch.mock.calls) expect(init.headers['X-TENANT-ID']).toBeUndefined()
  })

  it('INVALID_EMPLOYEE keeps the refused people in details', () => {
    const e = toDoorError({ statusCode: 400, data: { code: 'INVALID_EMPLOYEE', message: 'Not allowed.', error: { details: { user_ids: ['u2'] } } } })
    expect(e.details.user_ids).toEqual(['u2'])
    expect(MAX_GRANT).toBe(500)
  })
})

describe('canHaveDoorAccess', () => {
  it('needs an active employee with the Hub app; unknown Hub status is left to the backend', () => {
    expect(canHaveDoorAccess({ status: 'active', hasHubApp: true })).toBe(true)
    expect(canHaveDoorAccess({ status: 'active' })).toBe(true)
    expect(canHaveDoorAccess({ status: 'active', hasHubApp: false })).toBe(false)
    expect(canHaveDoorAccess({ status: 'inactive', hasHubApp: true })).toBe(false)
  })
})

describe('toDoorError', () => {
  const env = (data: any, statusCode = 400) => ({ statusCode, data })
  it('VALIDATION_ERROR: per-field messages from error.fields', () => {
    const e = toDoorError(env({ code: 'VALIDATION_ERROR', message: 'name: This field is required.',
      error: { type: 'VALIDATION', fields: { name: [{ code: 'REQUIRED', message: 'This field is required.' }] } } }))
    expect(e.fields).toEqual({ name: 'This field is required.' })
    expect(e.message).toBe('name: This field is required.')
  })
  it('business error: the field comes from error.details.field', () => {
    const e = toDoorError(env({ code: 'INVALID_LOCATION', message: "This tower isn't in the facility.", error: { details: { field: 'tower_id' } } }))
    expect(e.fields).toEqual({ tower_id: "This tower isn't in the facility." })
  })
  it.each([
    ['FACILITY_NOT_MAPPED', 'facility_id'], ['ACCESS_POINT_IN_USE', 'access_point_id'],
    ['COMPANY_INACTIVE', 'company'], ['COMPANY_NOT_FOUND', 'company'], ['COMPANY_CHANGE_NOT_ALLOWED', 'company'],
  ])('%s falls back to %s when details.field is missing', (code, field) => {
    expect(toDoorError(env({ code, message: 'Why' })).fields).toEqual({ [field]: 'Why' })
  })
  it('codes without a field highlight nothing', () => {
    expect(toDoorError(env({ code: 'CREDENTIAL_NOT_CONFIGURED', message: "Save the company's door credential first." })).fields).toEqual({})
  })
  it('a bare 403 is PERMISSION_DENIED with a generic message', () => {
    expect(toDoorError({ statusCode: 403, data: {} })).toMatchObject({ code: 'PERMISSION_DENIED', status: 403 })
  })
})

describe('doorPermissions', () => {
  const p = (...actions: string[]) => doorPermissions(actions.map(a => `companies-door-access:${a}`))
  it('reads companies-door-access:* only', () => {
    expect(doorPermissions(['companies-list:create', 'companies-list:update'])).toMatchObject({ view: false, create: false, update: false, delete: false, test: false })
    expect(p('view')).toMatchObject({ view: true, create: false, update: false, delete: false, test: false })
  })
  it('saving the credential needs create the first time and update afterwards', () => {
    expect([p('create').saveCredential(false), p('create').saveCredential(true)]).toEqual([true, false])
    expect([p('update').saveCredential(false), p('update').saveCredential(true)]).toEqual([false, true])
  })
  it('test connection needs create or update', () => {
    expect([p('create').test, p('update').test, p('view', 'delete').test]).toEqual([true, true, false])
  })
})

describe('buildCredentialPayload', () => {
  const form = (o = {}) => ({ client_id: '', client_secret: '', is_active: true, api_base_url: '', token_url: '', ...o })
  it('create: client ID, secret and is_active; no URLs', () => {
    expect(buildCredentialPayload(form({ client_id: ' id-7788 ', client_secret: 's3cret' }), null))
      .toEqual({ client_id: 'id-7788', client_secret: 's3cret', is_active: true })
  })
  it('edit: a blank secret is left out so the saved one is kept', () => {
    const body = buildCredentialPayload(form(), credential())
    expect(body).toEqual({})
    expect('client_secret' in body).toBe(false)
  })
  it('edit: only what changed', () => {
    expect(buildCredentialPayload(form({ client_secret: 'new', is_active: false, token_url: 'https://t' }), credential()))
      .toEqual({ client_secret: 'new', is_active: false, token_url: 'https://t' })
    expect(buildCredentialPayload(form({ client_id: 'id-9' }), credential())).toEqual({ client_id: 'id-9' })
  })
})

describe('changedDoorFields', () => {
  it('sends the changed fields only; an emptied location is null', () => {
    const d = door()
    const same = { facility_id: 'f1', tower_id: 't1', floor_id: null, wing_id: null, name: 'Main entrance', organization_id: 'org-1', access_point_id: 'ap-1', door_opening_timeout: 5 }
    expect(changedDoorFields(d, same)).toEqual({})
    expect(changedDoorFields(d, { ...same, name: 'Gate', tower_id: undefined })).toEqual({ name: 'Gate', tower_id: null })
    expect(changedDoorFields(d, { ...same, door_opening_timeout: 10 })).toEqual({ door_opening_timeout: 10 })
  })
})

describe('doorLocation', () => {
  it('joins the parts and skips missing ones', () => {
    expect(doorLocation(door())).toBe('HQ · Tower A')
    expect(doorLocation({ facility_name: 'HQ', tower_name: 'Tower A', floor_name: 'Floor 3', wing_name: 'East' })).toBe('HQ · Tower A · Floor 3 · East')
  })
})

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { createTestingPinia } from '@pinia/testing'
import dayjs from 'dayjs'
import { Modal, message } from 'ant-design-vue'
import SpocDoorsPage from '../../app/pages/spoc/doors/index.vue'
import DoorAccessDrawer from '../../components/spoc/DoorAccessDrawer.vue'
import EmployeeDoorsModal from '../../components/spoc/EmployeeDoorsModal.vue'

vi.setConfig({ testTimeout: 20000 })

const m = vi.hoisted(() => ({
  listClientDoors: vi.fn(), listDoorAccess: vi.fn(), grantDoorAccess: vi.fn(), revokeDoorAccess: vi.fn(),
  getEmployeeDoors: vi.fn(), setEmployeeDoors: vi.fn(),
}))
vi.mock('../../composables/doorAccessService', async (orig) => ({ ...(await orig<any>()), useDoorAccessService: () => m }))

const door = (o = {}) => ({ id: 'd1', name: 'Main entrance', facility_id: 'f1', facility_name: 'HQ', tower_name: 'A', floor_name: null, wing_name: null, active_access_count: 2, ...o })
const emp = (id: string, o = {}) => ({ id, name: `Emp ${id}`, email: `${id}@x.com`, status: 'active', hasHubApp: true, ...o })
const apiError = (code: string, msg: string, error: any = {}) => ({ statusCode: 400, data: { success: false, code, message: msg, error } })
const employees = [emp('u1'), emp('u2'), emp('u3', { hasHubApp: false }), emp('u4', { status: 'inactive' })]

let w: any
const mount = async (c: any, props: any = {}) => {
  w = await mountSuspended(c, {
    props,
    global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { spoc: { employees, employeeCount: employees.length } } })] },
  })
  await flushPromises()
  return w
}
let confirmed: any[] = []
const answer = (ok: boolean) => vi.spyOn(Modal, 'confirm').mockImplementation(((o: any) => { confirmed.push(o); ok ? o.onOk() : o.onCancel() }) as any)

beforeEach(() => {
  vi.resetAllMocks()
  confirmed = []
  vi.spyOn(message, 'success').mockImplementation((() => {}) as any)
  vi.spyOn(message, 'error').mockImplementation((() => {}) as any)
  m.listClientDoors.mockResolvedValue([door()])
  m.listDoorAccess.mockResolvedValue([{ user_id: 'u2', user_name: 'Emp u2', valid_until: null, granted_at: '2026-12-01T00:00:00Z', granted_by_name: 'Spoc' }])
})
afterEach(() => { w?.unmount(); vi.restoreAllMocks(); document.body.innerHTML = '' })

describe('SPOC doors page', () => {
  it('lists doors with location and the people count, never the Spintly IDs', async () => {
    m.listClientDoors.mockResolvedValue([door({ organization_id: 'org-1', access_point_id: 'ap-1' })])
    await mount(SpocDoorsPage)
    expect(m.listClientDoors).toHaveBeenCalledWith()
    expect(w.text()).toContain('Main entrance')
    expect(w.text()).toContain('HQ · A')
    expect(w.text()).not.toContain('org-1')
    expect(w.text()).not.toContain('ap-1')
  })

  it('shows the empty state', async () => {
    m.listClientDoors.mockResolvedValue([])
    await mount(SpocDoorsPage)
    expect(w.find('[data-testid="doors-empty"]').text()).toContain('No doors yet. Your facility admin adds doors for your company.')
  })

  it('MISSING_COMPANY stops the page with the message as given', async () => {
    m.listClientDoors.mockRejectedValue(apiError('MISSING_COMPANY', 'Your account is not linked to a company.'))
    await mount(SpocDoorsPage)
    expect(w.find('[data-testid="doors-stopped"]').text()).toContain('Your account is not linked to a company.')
    expect(w.find('[data-testid="doors-empty"]').exists()).toBe(false)
  })
})

describe('Manage access drawer', () => {
  const open = () => mount(DoorAccessDrawer, { open: true, door: door() })

  it('offers only active employees with the Hub app who have no access yet', async () => {
    await open()
    expect(m.listDoorAccess).toHaveBeenCalledWith('d1')
    expect(w.vm.employeeOptions.map((o: any) => o.value)).toEqual(['u1'])
    expect(document.body.textContent).toContain('No end date')
  })

  it('gives access with no end date and toasts the number granted', async () => {
    m.grantDoorAccess.mockResolvedValue({ code: 'OK', message: '', data: { granted: ['u1'], skipped: [] } })
    await open()
    w.vm.selected = ['u1']
    await w.vm.grant()
    expect(m.grantDoorAccess).toHaveBeenCalledWith('d1', ['u1'], null)
    expect(message.success).toHaveBeenCalledWith('Access given to 1 employee(s)')
    expect(w.emitted('changed')).toHaveLength(1)
  })

  it('sends the end date as ISO; a past one is refused before calling the API', async () => {
    m.grantDoorAccess.mockResolvedValue({ code: 'OK', message: '', data: { granted: ['u1'], skipped: [] } })
    await open()
    w.vm.selected = ['u1']
    w.vm.validUntil = dayjs().subtract(1, 'hour')
    await w.vm.grant()
    expect(m.grantDoorAccess).not.toHaveBeenCalled()
    expect(w.vm.fieldErrors.valid_until).toBe('Must be in the future.')
    const until = dayjs().add(2, 'day')
    w.vm.validUntil = until
    await w.vm.grant()
    expect(m.grantDoorAccess).toHaveBeenCalledWith('d1', ['u1'], until.toISOString())
  })

  it('INVALID_EMPLOYEE marks the refused people on the employees field', async () => {
    m.grantDoorAccess.mockRejectedValue(apiError('INVALID_EMPLOYEE', 'Some employees cannot be given access.', { details: { user_ids: ['u3'] } }))
    await open()
    w.vm.selected = ['u1', 'u3']
    await w.vm.grant()
    expect(w.vm.failedIds).toEqual(['u3'])
    expect(w.vm.fieldErrors.user_ids).toBe('Some employees cannot be given access.')
    expect(w.vm.employeeOptions.map((o: any) => o.value)).toContain('u3')
    expect(w.vm.error).toBe('')
  })

  it('remove access confirms, then DELETEs the selected people', async () => {
    m.revokeDoorAccess.mockResolvedValue({ code: 'OK', message: 'Access removed.', data: { revoked: 1 } })
    answer(true)
    await open()
    w.vm.toRemove = ['u2']
    await w.vm.revoke()
    expect(confirmed[0].title).toBe('Remove access to Main entrance for 1 employee?')
    expect(m.revokeDoorAccess).toHaveBeenCalledWith('d1', ['u2'])
    expect(w.emitted('changed')).toHaveLength(1)
  })

  it('cancelling the confirmation removes nobody', async () => {
    answer(false)
    await open()
    w.vm.toRemove = ['u2']
    await w.vm.revoke()
    expect(m.revokeDoorAccess).not.toHaveBeenCalled()
  })

  it('DOOR_NOT_FOUND closes the drawer and refreshes the list', async () => {
    m.revokeDoorAccess.mockRejectedValue({ statusCode: 404, data: { code: 'DOOR_NOT_FOUND', message: 'This door is no longer available.' } })
    answer(true)
    await open()
    w.vm.toRemove = ['u2']
    await w.vm.revoke()
    expect(message.error).toHaveBeenCalledWith('This door is no longer available.')
    expect(w.emitted('gone')).toHaveLength(1)
    expect(w.emitted('update:open')!.at(-1)).toEqual([false])
  })
})

describe('Employee doors modal', () => {
  beforeEach(() => {
    m.listClientDoors.mockResolvedValue([door(), door({ id: 'd2', name: 'Back door' }), door({ id: 'd3', name: 'Lobby', facility_name: 'Annex' })])
    m.getEmployeeDoors.mockResolvedValue([{ door_id: 'd1', door_name: 'Main entrance', valid_until: '2026-12-31T18:30:00Z' }])
  })

  it('groups doors by facility and ticks the ones the employee has', async () => {
    await mount(EmployeeDoorsModal, { open: true, employee: emp('u1') })
    expect(m.getEmployeeDoors).toHaveBeenCalledWith('u1')
    expect(w.vm.groups.map((g: any) => [g.facility, g.doors.length])).toEqual([['HQ', 2], ['Annex', 1]])
    expect([...w.vm.ticked]).toEqual(['d1'])
    expect(document.body.textContent).toContain('Doors for Emp u1')
    expect(document.body.textContent).toContain('until')
  })

  it('save PUTs the whole ticked set', async () => {
    m.setEmployeeDoors.mockResolvedValue({ code: 'OK', message: '', data: { granted: ['d3'], revoked: ['d1'] } })
    await mount(EmployeeDoorsModal, { open: true, employee: emp('u1') })
    w.vm.toggle('d1', false)
    w.vm.toggle('d3', true)
    await w.vm.save()
    expect(m.setEmployeeDoors).toHaveBeenCalledWith('u1', ['d3'])
    expect(message.success).toHaveBeenCalledWith('Doors updated')
  })

  it('without the Hub app: shows the hint, new doors cannot be ticked, unticking still works', async () => {
    m.setEmployeeDoors.mockResolvedValue({ code: 'OK', message: '', data: { granted: [], revoked: ['d1'] } })
    await mount(EmployeeDoorsModal, { open: true, employee: emp('u3', { hasHubApp: false }) })
    expect(w.vm.eligible).toBe(false)
    expect(document.body.textContent).toContain('Turn on the Hub app for this employee to give door access')
    const box = (id: string) => {
      const el = document.querySelector(`[data-testid="door-${id}"]`)!
      return (el.matches('input') ? el : el.querySelector('input')) as HTMLInputElement
    }
    expect(box('d2').disabled).toBe(true)
    expect(box('d1').disabled).toBe(false)
    w.vm.toggle('d1', false)
    await w.vm.save()
    expect(m.setEmployeeDoors).toHaveBeenCalledWith('u3', [])
  })

  it('DOOR_NOT_FOUND reloads the doors and keeps the message', async () => {
    m.setEmployeeDoors.mockRejectedValue(apiError('DOOR_NOT_FOUND', 'One of the doors is no longer available.'))
    await mount(EmployeeDoorsModal, { open: true, employee: emp('u1') })
    await w.vm.save()
    expect(m.listClientDoors).toHaveBeenCalledTimes(2)
    expect(w.vm.error).toBe('One of the doors is no longer available.')
  })
})

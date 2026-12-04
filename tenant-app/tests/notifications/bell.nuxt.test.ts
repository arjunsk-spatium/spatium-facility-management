import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended, mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'
import { notification as popup } from 'ant-design-vue'
import NotificationBell from '../../components/NotificationBell.vue'
import { safeLink } from '../../composables/notificationService'

const m = vi.hoisted(() => ({ listNotifications: vi.fn(), getUnreadCount: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() }))
const { nav } = vi.hoisted(() => ({ nav: vi.fn() }))
vi.mock('../../composables/notificationService', async (orig) => ({ ...(await orig<any>()), useNotificationService: () => m }))
mockNuxtImport('navigateTo', () => nav)

const item = (o = {}) => ({ id: 'n1', event_type: 'invoice_review_requested', title: 'Invoice waiting for your approval', body: 'Ravi sent it', link: '/invoices/i1', object_id: 'i1', is_read: false, read_at: null, created_at: '2026-07-01T10:00:00Z', ...o })
const pageOf = (results: any[], next: string | null = null) => ({ count: results.length, next, previous: null, results })
let w: any
const mount = async () => { w = await mountSuspended(NotificationBell); await flushPromises(); return w }
beforeEach(() => {
  vi.restoreAllMocks(); vi.resetAllMocks()
  m.getUnreadCount.mockResolvedValue(2); m.listNotifications.mockResolvedValue(pageOf([item()])); m.markRead.mockResolvedValue(1); m.markAllRead.mockResolvedValue(0)
})
afterEach(() => { w?.unmount(); vi.useRealTimers(); document.body.innerHTML = '' })

describe('notification bell', () => {
  it('shows the unread number without loading the list', async () => {
    await mount()
    expect(w.find('[data-testid="bell"]').attributes('aria-label')).toBe('Notifications, 2 unread')
    expect(m.listNotifications).not.toHaveBeenCalled()
  })

  it('opens, marks as read and follows the link', async () => {
    await mount()
    w.vm.open = true
    await flushPromises()
    expect(w.vm.items[0].body).toBe('Ravi sent it')
    await w.vm.go(w.vm.items[0])
    await flushPromises()
    expect(m.markRead).toHaveBeenCalledWith('n1')
    expect(nav).toHaveBeenCalledWith('/invoices/i1')
    expect(w.vm.unread).toBe(1)
  })

  it('marks all as read', async () => {
    await mount()
    await w.vm.load()
    await w.vm.readAll()
    expect(w.vm.unread).toBe(0)
    expect(w.vm.items.every((n: any) => n.is_read)).toBe(true)
  })

  it('loads older ones without repeating', async () => {
    const first = Array.from({ length: 10 }, (_, i) => item({ id: `a${i}` }))
    m.listNotifications.mockResolvedValueOnce(pageOf(first, 'next')).mockResolvedValueOnce(pageOf([item({ id: 'a9' }), item({ id: 'b' })]))
    await mount()
    await w.vm.load()
    await w.vm.load(10)
    expect(m.listNotifications).toHaveBeenLastCalledWith({ page: 2, page_size: 10 })
    expect(w.vm.items).toHaveLength(11)
  })

  it('announces a new one, but not those waiting at sign-in, and survives a failed check', async () => {
    const info = vi.spyOn(popup, 'info').mockImplementation((() => {}) as any)
    await mount()
    expect(info).not.toHaveBeenCalled()
    m.getUnreadCount.mockRejectedValueOnce(new Error('offline'))
    await w.vm.check()
    m.getUnreadCount.mockResolvedValue(3)
    await w.vm.check()
    expect(info).toHaveBeenCalledTimes(1)
    await w.vm.check()
    expect(info).toHaveBeenCalledTimes(1)
  })

  it('checks every 30 s and stops on leaving', async () => {
    vi.useFakeTimers()
    await mount()
    const n = m.getUnreadCount.mock.calls.length
    await vi.advanceTimersByTimeAsync(30_000)
    expect(m.getUnreadCount).toHaveBeenCalledTimes(n + 1)
    w.unmount()
    await vi.advanceTimersByTimeAsync(90_000)
    expect(m.getUnreadCount).toHaveBeenCalledTimes(n + 1)
  })

  it('shows a failed load', async () => {
    m.listNotifications.mockRejectedValue({ data: { message: 'Offline' } })
    await mount()
    await w.vm.load()
    expect(w.vm.error).toBe('Offline')
  })

  it('only follows paths inside the portal', () => {
    expect(['/invoices/1', '//evil.test', 'https://evil.test', '/\\evil.test', 'javascript:alert(1)', ''].map(safeLink))
      .toEqual(['/invoices/1', null, null, null, null, null])
  })
})

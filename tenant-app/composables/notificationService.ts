import type { Page } from './invoiceTypes'

export interface AppNotification {
    id: string; event_type: string; title: string; body: string
    link: string                 // path inside the portal, or ''
    object_id: string | null; is_read: boolean; read_at: string | null; created_at: string
}

export const useNotificationService = () => {
    const { $api } = useNuxtApp()
    const B = '/api/portal/notifications'
    return {
        listNotifications: async (q: { page?: number; page_size?: number; unread?: boolean } = {}) =>
            (await $api<any>(`${B}/`, { query: { ...q, unread: q.unread || undefined } })).data as Page<AppNotification>,
        getUnreadCount: async () => (await $api<any>(`${B}/unread-count/`)).data.unread as number,
        markRead: async (id: string) => (await $api<any>(`${B}/${id}/read/`, { method: 'POST' })).data.unread as number,
        markAllRead: async () => (await $api<any>(`${B}/read-all/`, { method: 'POST' })).data.unread as number,
    }
}

/** Only follow paths inside the portal. */
export const safeLink = (link: string): string | null => (/^\/(?![/\\])/.test(link) ? link : null)

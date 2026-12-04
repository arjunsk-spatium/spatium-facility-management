<template>
  <a-popover v-model:open="open" trigger="click" placement="bottomRight" :overlay-style="{ width: 'min(380px, 94vw)' }">
    <template #title>
      <div class="flex items-center justify-between">
        <span>Notifications</span>
        <a-button v-if="unread" type="link" size="small" data-testid="read-all" @click="readAll">Mark all as read</a-button>
      </div>
    </template>
    <template #content>
      <a-alert v-if="error" type="error" show-icon :message="error">
        <template #action><a-button size="small" @click="load()">Retry</a-button></template>
      </a-alert>
      <a-spin :spinning="loading">
        <div class="max-h-96 overflow-y-auto" data-testid="notification-list">
          <p v-if="!items.length && !loading && !error" class="text-center text-gray-500 p-6 mb-0">You have no notifications.</p>
          <button v-for="n in items" :key="n.id" type="button" data-testid="notification"
            class="block w-full text-left px-2 py-2 border-0 border-b border-gray-100 dark:border-gray-700 cursor-pointer bg-transparent hover:bg-black/5 dark:hover:bg-white/10"
            @click="go(n)">
            <div class="flex gap-2">
              <span class="mt-2 h-2 w-2 rounded-full shrink-0" :class="n.is_read ? 'bg-transparent' : 'bg-blue-500'" />
              <div class="min-w-0">
                <div class="dark:text-gray-100" :class="!n.is_read && 'font-semibold'">{{ n.title }}</div>
                <div class="text-sm text-gray-500 dark:text-gray-400 wrap-break-word">{{ n.body }}</div>
                <div class="text-xs text-gray-400">{{ formatDisplayDateTime(n.created_at) }}</div>
              </div>
            </div>
          </button>
        </div>
      </a-spin>
      <a-button v-if="more" type="link" block :loading="loading" data-testid="notifications-more" @click="load(items.length)">Show older</a-button>
    </template>
    <a-badge :count="unread" :overflow-count="99" size="small">
      <a-button type="text" shape="circle" :aria-label="unread ? `Notifications, ${unread} unread` : 'Notifications'" data-testid="bell">
        <template #icon><BellOutlined class="text-lg dark:text-neutral-300" /></template>
      </a-button>
    </a-badge>
  </a-popover>
</template>

<script setup lang="ts">
import { BellOutlined } from '@ant-design/icons-vue'
import { safeLink, useNotificationService, type AppNotification } from '../composables/notificationService'

const PAGE = 10
const EVERY_MS = 30_000

const service = useNotificationService()
const { formatDisplayDateTime } = useDate()

const open = ref(false)
const unread = ref(0)
const items = ref<AppNotification[]>([])
const more = ref(false)
const loading = ref(false)
const error = ref('')

const load = async (from = 0) => {
  loading.value = true
  error.value = ''
  try {
    const res = await service.listNotifications({ page: Math.floor(from / PAGE) + 1, page_size: PAGE })
    // New entries shift the pages, so skip any already shown
    const shown = new Set(from ? items.value.map(n => n.id) : [])
    items.value = [...(from ? items.value : []), ...res.results.filter(n => !shown.has(n.id))]
    more.value = !!res.next
  } catch (err: any) {
    error.value = err?.data?.message ?? 'Could not load notifications'
  } finally {
    loading.value = false
  }
}
watch(open, (o) => { if (o) void load() })

let checking = false
let first = true
/** A failed check is silent: the next one tries again. */
const check = async () => {
  if (checking || document.hidden) return
  checking = true
  try {
    const count = await service.getUnreadCount()
    const grew = !first && count > unread.value
    unread.value = count
    first = false
    if (open.value && grew) await load()
    else if (grew) {
      const latest = (await service.listNotifications({ page: 1, page_size: 1, unread: true })).results[0]
      if (latest) notification.info({ message: latest.title, description: latest.body, key: latest.id, onClick: () => { notification.close(latest.id); void go(latest) } })
    }
  } catch {
    // next check
  } finally {
    checking = false
  }
}

const go = async (n: AppNotification) => {
  if (!n.is_read) {
    n.is_read = true
    service.markRead(n.id).then((c) => { unread.value = c }).catch(() => { n.is_read = false })
  }
  open.value = false
  const to = safeLink(n.link)
  if (to) await navigateTo(to)
}
const readAll = async () => {
  try {
    unread.value = await service.markAllRead()
    items.value = items.value.map(n => ({ ...n, is_read: true }))
  } catch (err: any) {
    message.error(err?.data?.message ?? 'Could not mark as read')
  }
}

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void check()
  timer = setInterval(check, EVERY_MS)
  document.addEventListener('visibilitychange', check)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', check)
})
</script>

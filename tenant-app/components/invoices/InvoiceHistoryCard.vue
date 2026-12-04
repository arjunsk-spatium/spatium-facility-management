<template>
  <a-card data-testid="history-card">
    <template #title><HistoryOutlined /> History</template>
    <a-alert v-if="error" type="error" show-icon :message="error" class="mb-3!">
      <template #action><a-button size="small" @click="load()">Retry</a-button></template>
    </a-alert>
    <a-spin :spinning="loading">
      <a-timeline v-if="events.length">
        <a-timeline-item v-for="e in events" :key="e.id" :color="COLORS[e.event_type] ?? 'blue'">
          <div class="font-semibold dark:text-gray-100">{{ e.title }} by {{ e.actor.name || 'Unnamed user' }}</div>
          <div class="text-gray-500 dark:text-gray-400 text-sm">{{ formatDisplayDateTime(e.occurred_at) }}</div>
          <div class="dark:text-gray-200">{{ e.message }}</div>
          <div v-for="(d, i) in details(e)" :key="i" class="text-sm text-gray-500 dark:text-gray-400 whitespace-pre-line">{{ d }}</div>
        </a-timeline-item>
      </a-timeline>
      <p v-else-if="!loading && !error" class="text-center text-gray-500 mb-0">No history yet.</p>
    </a-spin>
    <a-button v-if="more" block :loading="loading" data-testid="history-more" @click="load(events.length)">Show older</a-button>
  </a-card>
</template>

<script setup lang="ts">
import { HistoryOutlined } from '@ant-design/icons-vue'
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError } from '../../composables/useInvoiceErrors'
import { formatMoney } from '../../composables/useMoney'
import type { InvoiceEvent } from '../../composables/invoiceTypes'

const PAGE = 20
const COLORS: Record<string, string> = {
  created: 'green', approved: 'green', submitted: 'green', payment_recorded: 'green', cancelled: 'red', deleted: 'red',
  payment_reversed: 'red', pdf_downloaded: 'gray', changes_requested: 'orange', review_withdrawn: 'orange',
}
const MONEY = ['subtotal', 'tax_total', 'grand_total']

/** Raise `revision` to reload after something changed. */
const props = defineProps<{ invoiceId: string; revision: number }>()
const { listHistory } = useInvoiceService()
const { formatDisplayDateTime } = useDate()

const events = ref<InvoiceEvent[]>([])
const more = ref(false)
const loading = ref(false)
const error = ref('')

const details = (e: InvoiceEvent): string[] => {
  const d = e.data ?? {}
  const show = (field: string, v: string) => (!v ? '(empty)' : MONEY.includes(field) ? formatMoney(v) : v)
  const out = (d.changes ?? []).map(c => `${c.label}: ${show(c.field, c.old)} → ${show(c.field, c.new)}`)
  if (d.lines_changed) out.push('Line items changed')
  if (d.reference_number) out.push(`Reference: ${d.reference_number}`)
  if (d.tds_amount && Number(d.tds_amount)) out.push(`Received ${formatMoney(d.amount)}, TDS ${formatMoney(d.tds_amount)}`)
  if (d.file) out.push(`File: ${d.file}`)
  if (d.comment) out.push(`Comment: ${d.comment}`)
  if (d.reason) out.push(`Reason: ${d.reason}`)
  return out
}

let requestId = 0
const load = async (from = 0) => {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const res = await listHistory(props.invoiceId, { page: Math.floor(from / PAGE) + 1, page_size: PAGE })
    if (id !== requestId) return
    // New entries shift the pages, so skip any already shown
    const shown = new Set(from ? events.value.map(e => e.id) : [])
    events.value = [...(from ? events.value : []), ...res.results.filter(e => !shown.has(e.id))]
    more.value = !!res.next
  } catch (err) {
    if (id === requestId) error.value = toInvoiceError(err).message
  } finally {
    if (id === requestId) loading.value = false
  }
}
watch(() => props.revision, () => load())
onMounted(() => load())
</script>

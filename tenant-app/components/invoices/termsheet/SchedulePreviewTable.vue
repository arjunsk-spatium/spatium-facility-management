<template>
  <div>
    <a-range-picker v-model:value="range" value-format="YYYY-MM-DD" format="DD-MM-YYYY" class="mb-3!" @change="load" />
    <a-alert v-if="error" type="warning" show-icon :message="error" class="mb-3!" />
    <a-table v-else :columns="columns" :data-source="rows" row-key="key" size="small" :loading="loading"
      :pagination="{ pageSize: 12, hideOnSinglePage: true, showSizeChanger: false }" :scroll="{ x: 'max-content' }">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'period'">
          {{ formatDisplayDate(record.period_from) }} – {{ formatDisplayDate(record.period_to) }}
        </template>
        <template v-else-if="column.key === 'days'">{{ record.days_billed }}/{{ record.days_in_month }}</template>
        <MoneyText v-else-if="column.key === 'monthly_rate'" :value="record.monthly_rate" />
        <template v-else-if="column.key === 'slots'">{{ record.slots ?? '—' }}</template>
        <MoneyText v-else-if="column.key === 'amount'" :value="record.amount" />
      </template>
    </a-table>
    <div v-if="data && !error" class="mt-3 text-right space-y-1 dark:text-gray-100" data-testid="schedule-totals">
      <div v-for="(amount, type) in data.totals" :key="type">{{ CHARGE_LABELS[type] }}: {{ formatMoney(amount) }}</div>
      <div class="font-semibold">Total: {{ formatMoney(data.grand_total) }}</div>
    </div>
    <p class="text-xs text-gray-500 dark:text-gray-400 mt-2 mb-0">
      Amounts before tax. A month splits into two rows when the rate changes mid-month.
    </p>
  </div>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../../composables/invoiceService'
import { toInvoiceError } from '../../../composables/useInvoiceErrors'
import { formatMoney } from '../../../composables/useMoney'
import { CHARGE_LABELS } from '../../../composables/useTermsheetForm'
import type { SchedulePreview } from '../../../composables/invoiceTypes'

const props = defineProps<{ termsheetId: string }>()
const { getSchedulePreview } = useInvoiceService()
const { formatDisplayDate } = useDate()

const columns = [
  { title: 'Item', dataIndex: 'item', key: 'item' },
  { title: 'Period', key: 'period' },
  { title: 'Days', key: 'days' },
  { title: 'Monthly rate', key: 'monthly_rate', align: 'right' as const },
  { title: 'Slots', key: 'slots' },
  { title: 'Amount', key: 'amount', align: 'right' as const },
]
const range = ref<[string, string] | null>(null)
const data = ref<SchedulePreview | null>(null)
const loading = ref(false)
const error = ref('')
const rows = computed(() => (data.value?.rows ?? []).map((r, i) => ({ ...r, key: i })))

let requestId = 0
const load = async () => {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const res = await getSchedulePreview(props.termsheetId, range.value?.[0], range.value?.[1])
    if (id === requestId) data.value = res
  } catch (err) {
    if (id === requestId) error.value = toInvoiceError(err).message
  } finally {
    if (id === requestId) loading.value = false
  }
}
onMounted(load)
defineExpose({ load })
</script>

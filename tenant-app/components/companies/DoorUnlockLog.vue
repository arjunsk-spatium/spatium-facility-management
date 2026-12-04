<template>
  <div class="flex flex-col gap-4" data-testid="door-unlock-log">
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <a-select v-model:value="filters.company_id" :options="companies" allow-clear show-search option-filter-prop="label"
        placeholder="All companies" data-testid="log-company" @change="onCompanyChange" />
      <a-select v-model:value="filters.door_id" :options="doorOptions" allow-clear show-search option-filter-prop="label"
        placeholder="All doors" data-testid="log-door" @change="reload" />
      <a-select v-model:value="filters.status" :options="STATUSES" allow-clear placeholder="Any result" data-testid="log-status"
        @change="reload" />
      <a-range-picker v-model:value="range" value-format="YYYY-MM-DD" :placeholder="['From', 'To']" @change="reload" />
      <a-input-search v-model:value="refSearch" allow-clear placeholder="Find by reference" data-testid="log-ref" />
    </div>

    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>

    <ResponsiveDataView :columns="columns" :data="shown" :loading="loading" row-key="id" :pagination="pagination">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'time'">{{ formatDisplayDateTime(record.created_at) }}</template>
        <template v-else-if="column.key === 'door'">{{ record.door_name || 'Removed door' }}</template>
        <template v-else-if="column.key === 'employee'">{{ record.user_name || '—' }}</template>
        <template v-else-if="column.key === 'result'">
          <a-tooltip v-if="record.status === 'failure'" :title="record.error_message || undefined">
            <a-tag color="red">Failed</a-tag>
          </a-tooltip>
          <a-tag v-else color="green">Opened</a-tag>
        </template>
        <a-typography-text v-else-if="column.key === 'ref'" :copyable="{ text: record.request_id }" class="font-mono">
          {{ shortRef(record.request_id) }}
        </a-typography-text>
      </template>

      <template #mobileCard="{ record }">
        <a-card size="small" class="mb-3">
          <div class="flex justify-between items-start gap-2">
            <div>
              <div class="font-medium text-gray-900 dark:text-gray-100">{{ record.door_name || 'Removed door' }}</div>
              <div class="text-sm text-gray-500 dark:text-gray-400">{{ record.user_name || '—' }}</div>
            </div>
            <a-tag :color="record.status === 'failure' ? 'red' : 'green'" class="m-0!">
              {{ record.status === 'failure' ? 'Failed' : 'Opened' }}</a-tag>
          </div>
          <div v-if="record.status === 'failure' && record.error_message" class="text-sm text-red-600 dark:text-red-400 mt-2">
            {{ record.error_message }}</div>
          <div class="flex justify-between items-center mt-2 text-xs text-gray-500 dark:text-gray-400">
            <span>{{ formatDisplayDateTime(record.created_at) }}</span>
            <a-typography-text :copyable="{ text: record.request_id }" class="font-mono text-xs">{{ shortRef(record.request_id) }}</a-typography-text>
          </div>
        </a-card>
      </template>
    </ResponsiveDataView>
  </div>
</template>

<script setup lang="ts">
import ResponsiveDataView from '../ResponsiveDataView.vue'
import { toDoorError, useDoorAccessService, type DoorLog, type DoorLogParams } from '../../composables/doorAccessService'

type Option = { value: string; label: string }
const props = defineProps<{ companies: Option[]; companyId?: string }>()

const { listDoorLogs, listDoors } = useDoorAccessService()
const { formatDisplayDateTime } = useDate()

const STATUSES = [{ value: 'success', label: 'Opened' }, { value: 'failure', label: 'Failed' }]
const columns = [
  { title: 'Time', key: 'time' }, { title: 'Door', key: 'door' }, { title: 'Employee', key: 'employee' },
  { title: 'Result', key: 'result' }, { title: 'Ref', key: 'ref' },
]

const filters = reactive<Pick<DoorLogParams, 'company_id' | 'door_id' | 'status'>>({ company_id: props.companyId || undefined })
const range = ref<[string, string] | null>(null)
const refSearch = ref('')
const rows = ref<DoorLog[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const loading = ref(false)
const error = ref('')
const doorOptions = ref<Option[]>([])

const shortRef = (id: string) => (id || '').slice(0, 8)
// Employees quote the reference from the app: find it among the loaded rows
const shown = computed(() => {
  const q = refSearch.value.trim().toLowerCase()
  return q ? rows.value.filter(r => r.request_id?.toLowerCase().includes(q)) : rows.value
})

const pagination = computed(() => ({
  total: total.value, current: page.value, pageSize: pageSize.value, showSizeChanger: true,
  pageSizeOptions: ['10', '20', '50', '100'],
  onChange: (p: number, size: number) => {
    page.value = size !== pageSize.value ? 1 : p
    pageSize.value = size
    void load()
  },
}))

let requestId = 0
const load = async () => {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const data = await listDoorLogs({
      ...filters, from: range.value?.[0] || undefined, to: range.value?.[1] || undefined,
      page: page.value, page_size: pageSize.value,
    })
    if (id !== requestId) return
    rows.value = data?.results ?? []
    total.value = data?.count ?? 0
  } catch (err) {
    if (id === requestId) error.value = toDoorError(err).message
  } finally {
    if (id === requestId) loading.value = false
  }
}
const reload = () => {
  page.value = 1
  void load()
}

const loadDoorOptions = async () => {
  try {
    const data = await listDoors({ company_id: filters.company_id, page_size: 100 })
    doorOptions.value = (data?.results ?? []).map(d => ({ value: d.id, label: filters.company_id ? d.name : `${d.name} (${d.company_name})` }))
  } catch {
    doorOptions.value = []
  }
}
const onCompanyChange = () => {
  filters.door_id = undefined
  void loadDoorOptions()
  reload()
}

onMounted(() => {
  void loadDoorOptions()
  void load()
})

defineExpose({ filters, range, refSearch, shown, load, reload })
</script>

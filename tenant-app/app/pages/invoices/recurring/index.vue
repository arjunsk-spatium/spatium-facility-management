<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap justify-between items-center gap-3">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-0">Recurring templates</h1>
      <NuxtLink v-if="can('templates', 'create')" to="/invoices/recurring/new"><a-button type="primary">New template</a-button></NuxtLink>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <CompanySelect v-model="filters.company" placeholder="All clients" />
      <CategorySelect v-model="filters.category" channel="general" placeholder="All categories" />
      <a-select v-model:value="filters.status" :options="statuses" placeholder="All statuses" allow-clear />
      <a-input-search v-model:value="search" placeholder="Name or client" allow-clear />
    </div>
    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>
    <a-table :columns="columns" :data-source="rows" row-key="id" :loading="loading" :scroll="{ x: 'max-content' }"
      :pagination="{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }"
      @change="onTableChange">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'name'">
          <NuxtLink :to="`/invoices/recurring/${record.id}`">{{ record.name }}</NuxtLink>
          <a-tooltip v-if="record.warnings.length" :title="record.warnings.map((w: any) => w.message).join(' ')">
            <WarningOutlined class="ml-2 text-yellow-600" aria-label="Warning" />
          </a-tooltip>
        </template>
        <template v-else-if="column.key === 'period'">
          {{ formatDisplayDate(record.start_date) }} – {{ formatDisplayDate(record.end_date) }}
        </template>
        <template v-else-if="column.key === 'next'">
          {{ record.next_generation_date ? formatDisplayDate(record.next_generation_date) : '—' }}
        </template>
        <TemplateStatusTag v-else-if="column.key === 'status'" :status="record.status" />
        <a-space v-else-if="column.key === 'actions'">
          <NuxtLink :to="`/invoices/recurring/${record.id}`">Open</NuxtLink>
          <a-button v-if="record.status !== 'completed' && can('templates', 'pause_resume')" type="link" size="small" :loading="busyId === record.id"
            @click="toggle(record as RecurringTemplate)">{{ record.status === 'active' ? 'Pause' : 'Resume' }}</a-button>
        </a-space>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { WarningOutlined } from '@ant-design/icons-vue'
import { useInvoiceService } from '../../../../composables/invoiceService'
import { useInvoicePermissions } from '../../../../composables/useInvoicePermissions'
import { toInvoiceError } from '../../../../composables/useInvoiceErrors'
import type { RecurringTemplate, TemplateStatus } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const { listTemplates, pauseTemplate, resumeTemplate } = useInvoiceService()
const { formatDisplayDate } = useDate()
const { can } = useInvoicePermissions()

const columns = [
  { title: 'Name', key: 'name' },
  { title: 'Client', dataIndex: 'company_name', key: 'company' },
  { title: 'Category', dataIndex: 'category_name', key: 'category' },
  { title: 'Frequency', dataIndex: 'frequency_display', key: 'frequency' },
  { title: 'Period', key: 'period' },
  { title: 'Next run', key: 'next' },
  { title: 'Generated', dataIndex: 'generated_count', key: 'generated', align: 'right' as const },
  { title: 'Status', key: 'status' },
  { title: 'Actions', key: 'actions' },
]
const statuses = [
  { value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' }, { value: 'completed', label: 'Completed' },
]

const filters = reactive({
  company: null as string | null, category: null as string | null, status: undefined as TemplateStatus | undefined,
})
const search = ref('')
const rows = ref<RecurringTemplate[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const loading = ref(false)
const error = ref('')
const busyId = ref<string | null>(null)

let requestId = 0
const load = async () => {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const res = await listTemplates({
      company: filters.company ?? undefined, category: filters.category ?? undefined, status: filters.status,
      search: search.value.trim() || undefined, page: page.value, page_size: pageSize.value,
    })
    if (id !== requestId) return
    rows.value = res.results
    total.value = res.count
  } catch (err) {
    if (id === requestId) error.value = toInvoiceError(err).message
  } finally {
    if (id === requestId) loading.value = false
  }
}
const reload = () => { page.value = 1; return load() }

const toggle = async (t: RecurringTemplate) => {
  if (busyId.value) return
  busyId.value = t.id
  try {
    if (t.status === 'active') await pauseTemplate(t.id)
    else await resumeTemplate(t.id)
    message.success(t.status === 'active' ? 'Template paused' : 'Template resumed. Missed dates are caught up on the next daily run.')
  } catch (err) {
    message.error(toInvoiceError(err).message)
  } finally {
    busyId.value = null
  }
  // Also after an error: someone else may have changed it
  await load()
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(filters, reload)
watch(search, () => { clearTimeout(timer); timer = setTimeout(reload, 300) })
onBeforeUnmount(() => clearTimeout(timer))

const onTableChange = (p: any) => {
  page.value = p.pageSize !== pageSize.value ? 1 : p.current
  pageSize.value = p.pageSize
  load()
}
onMounted(load)
</script>

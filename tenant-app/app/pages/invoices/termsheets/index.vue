<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap justify-between items-center gap-3">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Termsheets</h1>
      <NuxtLink v-if="can('termsheet', 'create')" to="/invoices/termsheets/new"><a-button type="primary">New termsheet</a-button></NuxtLink>
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <CompanySelect :model-value="filters.company" placeholder="All clients" @update:model-value="setCompany" />
      <CompanyFacilitySelect v-model="filters.facility" :company="filters.company" placeholder="All facilities" />
      <a-select v-model:value="filters.status" :options="statuses" placeholder="All statuses" allow-clear />
      <a-input-search v-model:value="search" placeholder="Client, facility or agreement reference" allow-clear />
    </div>
    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>
    <a-table :columns="columns" :data-source="rows" row-key="id" :loading="loading" :scroll="{ x: 'max-content' }"
      :pagination="{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }"
      @change="onTableChange">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'version'">v{{ record.version }}</template>
        <TermsheetStatusTag v-else-if="column.key === 'status'" :status="record.status" />
        <template v-else-if="column.key === 'start'">{{ formatDisplayDate(record.rent_start_date) }}</template>
        <template v-else-if="column.key === 'end'">{{ formatDisplayDate(record.rent_end_date) }}</template>
        <MoneyText v-else-if="column.key === 'rent'" :value="rentOf(record as Termsheet)" />
        <LockOutlined v-else-if="column.key === 'locked' && record.is_locked" aria-label="Locked" />
        <NuxtLink v-else-if="column.key === 'actions'" :to="`/invoices/termsheets/${record.id}`">Open</NuxtLink>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { LockOutlined } from '@ant-design/icons-vue'
import { useInvoiceService } from '../../../../composables/invoiceService'
import { useInvoicePermissions } from '../../../../composables/useInvoicePermissions'
import { toInvoiceError } from '../../../../composables/useInvoiceErrors'
import type { Termsheet, TermsheetStatus } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const { listTermsheets } = useInvoiceService()
const { formatDisplayDate } = useDate()
const { can } = useInvoicePermissions()

const columns = [
  { title: 'Client', dataIndex: 'company_name', key: 'company' },
  { title: 'Facility', dataIndex: 'facility_name', key: 'facility' },
  { title: 'Version', key: 'version' },
  { title: 'Status', key: 'status' },
  { title: 'Start', key: 'start' },
  { title: 'End', key: 'end' },
  { title: 'Current rent', key: 'rent', align: 'right' as const },
  { title: 'Locked', key: 'locked' },
  { title: 'Actions', key: 'actions' },
]
const statuses = ['draft', 'active', 'superseded', 'expired'].map(value => ({ value, label: value[0]!.toUpperCase() + value.slice(1) }))

const filters = reactive({ company: null as string | null, facility: null as string | null, status: undefined as TermsheetStatus | undefined })
const search = ref('')
const rows = ref<Termsheet[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const loading = ref(false)
const error = ref('')

const rentOf = (t: Termsheet) => t.current_rates.find(r => r.charge_type === 'rent')?.current_monthly_rate ?? null
const setCompany = (id: string | null) => Object.assign(filters, { company: id, facility: null })

let requestId = 0
const load = async () => {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const res = await listTermsheets({
      company: filters.company ?? undefined, facility: filters.facility ?? undefined, status: filters.status,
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

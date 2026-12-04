<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap justify-between items-center gap-3">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-0">Invoices</h1>
      <a-dropdown v-if="canCreate" data-testid="new-invoice">
        <a-button type="primary">New invoice <DownOutlined /></a-button>
        <template #overlay>
          <a-menu>
            <a-menu-item v-if="can('invoice', 'create')" key="rent"><NuxtLink to="/invoices/rent/new">Rent / Receivable</NuxtLink></a-menu-item>
            <a-menu-item v-if="can('invoice', 'create')" key="consumption"><NuxtLink to="/invoices/consumption/new">Consumption</NuxtLink></a-menu-item>
            <a-menu-item v-if="can('templates', 'create')" key="recurring"><NuxtLink to="/invoices/recurring/new">Recurring template</NuxtLink></a-menu-item>
          </a-menu>
        </template>
      </a-dropdown>
    </div>

    <a-segmented v-if="sources.length > 1" :value="filters.source_type ?? 'all'" :options="typeOptions"
      class="self-start max-w-full overflow-x-auto" data-testid="type-switch"
      @change="(v: any) => setQuery({ source_type: v === 'all' ? undefined : v })" />

    <a-tabs :active-key="tab" @change="(k: any) => openTab(k)">
      <a-tab-pane v-for="t in TABS" :key="t.key">
        <template #tab>
          <span :data-testid="`tab-${t.key}`">{{ t.label }}
            <a-badge v-if="t.key === 'waiting' && counts?.waiting_for_approval" :count="counts.waiting_for_approval" :overflow-count="999" class="ml-1" />
            <span v-else-if="counts" class="text-gray-400">({{ counts[t.count] }})</span>
          </span>
        </template>
      </a-tab-pane>
    </a-tabs>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      <CompanySelect :model-value="filters.company ?? null" placeholder="All clients"
        @update:model-value="v => setQuery({ company: v ?? undefined })" />
      <a-range-picker :value="range" value-format="YYYY-MM-DD" :placeholder="['Invoice date from', 'to']"
        @change="(v: any) => setQuery({ date_from: v?.[0] || undefined, date_to: v?.[1] || undefined })" />
      <a-input-search v-model:value="search" placeholder="Invoice number or client" allow-clear />
      <a-select v-if="tab === 'all' || tab === 'draft'" :value="filters.review_status" :options="REVIEWS" placeholder="Any review status" allow-clear data-testid="review-filter"
        @change="(v: any) => setQuery({ review_status: v, ...(v && { status: 'draft', payment_status: undefined }) })" />
      <a-select v-if="tab === 'all' || tab === 'submitted'" :value="filters.payment_status" :options="PAYMENTS" placeholder="Any payment status" allow-clear data-testid="payment-filter"
        @change="(v: any) => setQuery({ payment_status: v, ...(v && { status: 'submitted', review_status: undefined }) })" />
    </div>

    <a-radio-group v-if="tab === 'waiting' && canApprove" :value="mine ? 'mine' : 'all'" button-style="solid" data-testid="approval-scope"
      @change="(e: any) => setQuery({ mine: e.target.value === 'mine' ? '1' : undefined })">
      <a-radio-button value="all">All</a-radio-button>
      <a-radio-button value="mine">Needs my approval<template v-if="counts"> ({{ counts.needs_my_approval }})</template></a-radio-button>
    </a-radio-group>

    <a-alert v-if="error" type="error" show-icon :message="error">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>

    <a-table :columns="columns" :data-source="rows" row-key="id" :loading="loading" :scroll="{ x: 'max-content' }"
      :pagination="{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }"
      @change="onTableChange">
      <template #emptyText>
        <div class="p-6">
          <template v-if="filtered || error">No invoices found</template>
          <div v-else data-testid="no-invoices">
            <p>No invoices yet.</p>
            <NuxtLink v-if="authStore.hasModule('configure')" to="/configure?tab=invoicing">Check the invoicing setup</NuxtLink>
          </div>
        </div>
      </template>
      <template #bodyCell="{ column, record }">
        <NuxtLink v-if="column.key === 'invoice_number'" :to="`/invoices/${record.id}`">{{ record.display_number }}</NuxtLink>
        <InvoiceSourceTag v-else-if="column.key === 'type'" :source="record.source_type" :auto="record.is_system_generated" />
        <template v-else-if="column.key === 'invoice_date'">{{ formatDisplayDate(record.invoice_date) }}</template>
        <template v-else-if="column.key === 'due'">{{ formatDisplayDate(record.due_date) }}</template>
        <template v-else-if="column.key === 'period'">
          {{ record.period_from ? `${formatDisplayDate(record.period_from)} – ${formatDisplayDate(record.period_to)}` : '-' }}
        </template>
        <MoneyText v-else-if="column.money" :value="record[column.key as string]" />
        <template v-else-if="column.key === 'status'">
          <InvoiceStatusTag :status="record.status" />
          <InvoiceReviewTag v-if="record.status === 'draft'" :status="record.review_status" />
        </template>
        <template v-else-if="column.key === 'payment'">
          <PaymentStatusTag v-if="record.status === 'submitted'" :status="record.payment_status" :overdue="record.is_overdue" />
          <template v-else>-</template>
        </template>
        <a-space v-else-if="column.key === 'actions'">
          <NuxtLink :to="`/invoices/${record.id}`">View</NuxtLink>
          <a-popconfirm v-if="record.status === 'draft' && !['pending', 'approved'].includes(record.review_status) && can('invoice', 'delete')" title="Delete this draft?" ok-text="Delete"
            @confirm="remove(record.id)">
            <a-button type="link" size="small" danger class="px-0">Delete</a-button>
          </a-popconfirm>
          <a-button v-else-if="record.status !== 'draft'" type="link" size="small" class="px-0" :loading="downloading === record.id"
            @click="pdf(record as InvoiceListItem)">PDF</a-button>
        </a-space>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { DownOutlined } from '@ant-design/icons-vue'
import { useInvoiceService } from '../../../composables/invoiceService'
import { toInvoiceError } from '../../../composables/useInvoiceErrors'
import { INVOICE_SOURCES, useInvoicePermissions } from '../../../composables/useInvoicePermissions'
import { usePdfDownload } from '../../../composables/usePdfDownload'
import type { InvoiceCounts, InvoiceListItem, InvoiceSource, InvoiceStatus, PaymentStatus, ReviewStatus } from '../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const { listInvoices, getInvoiceCounts, deleteDraft } = useInvoiceService()
const { downloadPdf } = usePdfDownload()
const { formatDisplayDate } = useDate()
const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

const { can } = useInvoicePermissions()
// The New invoice menu: rent and consumption need Create on All Invoices, a template needs Create on Recurring Templates
const canCreate = computed(() => can('invoice', 'create') || can('templates', 'create'))
const canApprove = computed(() => can('invoice', 'approve'))
const REVIEWS: { value: ReviewStatus; label: string }[] = [
  { value: 'approved', label: 'Approved' },
  { value: 'changes_requested', label: 'Changes requested' },
]
const PAYMENTS: { value: PaymentStatus; label: string }[] = [
  { value: 'pending', label: 'Payment pending' }, { value: 'partially_paid', label: 'Partially paid' }, { value: 'paid', label: 'Paid' },
]
const SOURCE_LABELS = { rent: 'Rent', consumption: 'Consumption', recurring: 'Recurring' }
// View on All Invoices covers every type
const sources = computed(() =>
  can('invoice', 'view') ? INVOICE_SOURCES.map(value => ({ value, label: SOURCE_LABELS[value] })) : [])
const typeOptions = computed(() => [{ value: 'all', label: 'All types' }, ...sources.value])

// --- the URL query holds the filters, so the list can be shared and survives a refresh ---
const oneOf = <X extends string>(v: string | undefined, allowed: X[]) => allowed.find(a => a === v)
const q = (k: string) => { const v = route.query[k]; return typeof v === 'string' && v ? v : undefined }
const SORTABLE = ['invoice_number', 'invoice_date', 'grand_total']
const filters = computed(() => ({
  status: oneOf<InvoiceStatus>(q('status'), ['draft', 'submitted', 'cancelled']),
  source_type: oneOf<InvoiceSource>(q('source_type'), ['rent', 'consumption', 'recurring']),
  review_status: oneOf<ReviewStatus>(q('review_status'), ['approved', 'changes_requested']),
  payment_status: oneOf<PaymentStatus>(q('payment_status'), ['pending', 'partially_paid', 'paid']),
  company: q('company'), date_from: q('date_from'), date_to: q('date_to'), search: q('search'),
}))
const TABS: { key: string; label: string; count: keyof InvoiceCounts }[] = [
  { key: 'all', label: 'All', count: 'all' }, { key: 'draft', label: 'Draft', count: 'draft' },
  { key: 'waiting', label: 'Waiting for approval', count: 'waiting_for_approval' },
  { key: 'submitted', label: 'Submitted', count: 'submitted' }, { key: 'cancelled', label: 'Cancelled', count: 'cancelled' },
]
const tab = computed(() => (q('tab') === 'waiting' ? 'waiting' : filters.value.status ?? 'all'))
const mine = computed(() => tab.value === 'waiting' && canApprove.value && q('mine') === '1')
const openTab = (key: string) => setQuery({
  tab: key === 'waiting' ? 'waiting' : undefined, status: key === 'waiting' || key === 'all' ? undefined : key,
  mine: undefined, review_status: undefined, payment_status: undefined,
})
const params = computed(() => {
  if (tab.value === 'waiting') {
    return { ...filters.value, status: undefined, review_status: undefined, payment_status: undefined,
      waiting_for_approval: true, needs_my_approval: mine.value || undefined }
  }
  // Drafts waiting for approval have their own tab
  return tab.value === 'draft' ? { ...filters.value, waiting_for_approval: false } : filters.value
})
const filtered = computed(() => tab.value === 'waiting' || Object.values(filters.value).some(Boolean))
const ordering = computed(() => {
  const o = q('ordering')
  return o && SORTABLE.includes(o.replace(/^-/, '')) ? o : '-invoice_date'
})
const page = computed(() => Math.max(1, Math.trunc(Number(q('page'))) || 1))
const pageSize = computed(() => [10, 20, 50, 100].find(n => n === Number(q('page_size'))) ?? 10)
const range = computed<any>(() =>
  filters.value.date_from || filters.value.date_to ? [filters.value.date_from ?? null, filters.value.date_to ?? null] : undefined)

const setQuery = (patch: Record<string, string | undefined>) =>
  router.replace({ query: { ...route.query, page: undefined, ...patch } })

const columns = computed<any[]>(() => {
  const sort = (key: string) => ({
    sorter: true,
    sortOrder: ordering.value === key ? 'ascend' : ordering.value === `-${key}` ? 'descend' : null,
  })
  return [
    { title: 'Number', key: 'invoice_number', ...sort('invoice_number') },
    { title: 'Type', key: 'type' },
    { title: 'Client', dataIndex: 'company_name', key: 'company' },
    { title: 'Facility', dataIndex: 'facility_name', key: 'facility' },
    { title: 'Invoice date', key: 'invoice_date', ...sort('invoice_date') },
    { title: 'Due date', key: 'due' },
    { title: 'Period', key: 'period' },
    { title: 'Taxable', key: 'subtotal', money: true, align: 'right' },
    { title: 'Tax', key: 'tax_total', money: true, align: 'right' },
    { title: 'Total', key: 'grand_total', money: true, align: 'right', ...sort('grand_total') },
    { title: 'Balance', key: 'balance_due', money: true, align: 'right' },
    { title: 'Payment', key: 'payment' },
    { title: 'Status', key: 'status' },
    { title: 'Actions', key: 'actions' },
  ]
})

const rows = ref<InvoiceListItem[]>([])
const total = ref(0)
const loading = ref(false)
const error = ref('')
const downloading = ref('')

// The tab numbers are a help only: the list works without them.
// They follow the filters that apply to every tab, so each number matches what its tab lists.
const countParams = computed(() => {
  const { source_type, company, date_from, date_to, search } = filters.value
  return { source_type, company, date_from, date_to, search }
})
const counts = ref<InvoiceCounts | null>(null)
let countsId = 0
const loadCounts = async () => {
  const id = ++countsId
  try {
    const res = await getInvoiceCounts(countParams.value)
    if (id === countsId) counts.value = res
  } catch {
    if (id === countsId) counts.value = null
  }
}

let requestId = 0
const load = async () => {
  void loadCounts()
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const res = await listInvoices({
      ...params.value,
      ordering: `${ordering.value},-created_at`,   // tie-breaker keeps pages stable
      page: page.value, page_size: pageSize.value,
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
watch(() => JSON.stringify([params.value, ordering.value, page.value, pageSize.value]), load)

const search = ref(filters.value.search ?? '')
let timer: ReturnType<typeof setTimeout> | undefined
watch(search, (v) => {
  clearTimeout(timer)
  const term = v.trim() || undefined
  if (term !== filters.value.search) timer = setTimeout(() => setQuery({ search: term }), 300)
})
watch(() => filters.value.search, (v) => {
  if ((v ?? '') !== search.value.trim()) search.value = v ?? ''
})
onBeforeUnmount(() => clearTimeout(timer))

const onTableChange = (p: any, _filters: any, sorter: any) => {
  const next = sorter?.order ? `${sorter.order === 'descend' ? '-' : ''}${sorter.columnKey}` : undefined
  const restart = p.pageSize !== pageSize.value || (next ?? '-invoice_date') !== ordering.value
  setQuery({
    ordering: next,
    page_size: p.pageSize === 10 ? undefined : String(p.pageSize),
    page: restart || p.current === 1 ? undefined : String(p.current),
  })
}

const remove = async (id: string) => {
  try {
    await deleteDraft(id)
    message.success('Draft deleted')
    if (rows.value.length === 1 && page.value > 1) await setQuery({ page: String(page.value - 1) })
    else await load()
  } catch (err) {
    message.error(toInvoiceError(err).message)
    await load()
  }
}

const pdf = async (row: InvoiceListItem) => {
  downloading.value = row.id
  try {
    await downloadPdf(row.id, row.display_number)
  } catch (err) {
    message.error(toInvoiceError(err).message)
  } finally {
    downloading.value = ''
  }
}

onMounted(load)
</script>

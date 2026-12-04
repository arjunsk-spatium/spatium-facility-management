<template>
  <div class="flex flex-col gap-6">
    <div class="flex flex-wrap justify-between items-center gap-3">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Tax Settings</h1>
      <a-button v-if="can('tax', 'create')" type="primary" data-testid="add-tax-setting" @click="openCreate()">
        <template #icon><PlusOutlined /></template>
        Add tax setting
      </a-button>
    </div>

    <a-alert v-if="uncovered.length" type="warning" show-icon data-testid="uncovered-categories"
      message="No default tax setting valid today for these categories">
      <template #description>
        <a-tag v-for="c in uncovered" :key="c.id" :class="['mb-1', { 'cursor-pointer': can('tax', 'create') }]"
          @click="can('tax', 'create') && openCreate(c.id)">
          {{ c.name }}
        </a-tag>
      </template>
    </a-alert>

    <div class="max-w-xs">
      <CategorySelect :model-value="categoryFilter" placeholder="All categories" @update:model-value="setFilter" />
    </div>

    <a-alert v-if="loadError" type="error" show-icon :message="loadError">
      <template #action><a-button size="small" @click="refresh">Retry</a-button></template>
    </a-alert>

    <a-table :columns="columns" :data-source="rows" :loading="loading" row-key="id" :scroll="{ x: 'max-content' }"
      :pagination="{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ['10', '20', '50', '100'] }"
      @change="onTableChange">
      <template #bodyCell="{ column, record }">
        <template v-if="column.key === 'billing_channel'">
          <a-tag :color="record.billing_channel === 'rent' ? 'blue' : 'purple'">
            {{ record.billing_channel === 'rent' ? 'Rent' : 'General' }}
          </a-tag>
        </template>
        <template v-else-if="column.key === 'hsn_sac_code'">
          {{ record.hsn_sac_code }}
          <a-tag v-if="record.is_default" color="green" class="ml-2">Default</a-tag>
        </template>
        <template v-else-if="column.key === 'gst_rate'">{{ record.gst_rate }}%</template>
        <template v-else-if="column.key === 'effective_from'">{{ formatDisplayDate(record.effective_from) }}</template>
        <template v-else-if="column.key === 'effective_to'">
          {{ record.effective_to ? formatDisplayDate(record.effective_to) : 'Open-ended' }}
        </template>
        <template v-else-if="column.key === 'actions'">
          <a-space>
            <a-button v-if="!record.is_default && can('tax', 'update')" type="link" size="small" @click="askMakeDefault(record as TaxSetting)">
              Make default
            </a-button>
            <a-button v-if="can('tax', 'update')" type="link" size="small" @click="openEdit(record as TaxSetting)">Edit</a-button>
            <a-popconfirm v-if="can('tax', 'delete')" title="Delete this tax setting?" ok-text="Delete" @confirm="remove(record.id)">
              <a-button type="link" size="small" danger>Delete</a-button>
            </a-popconfirm>
          </a-space>
        </template>
      </template>
    </a-table>

    <a-modal v-model:open="modalOpen" :title="editingId ? 'Edit tax setting' : 'Add tax setting'" ok-text="Save"
      :confirm-loading="saving" destroy-on-close @ok="save">
      <a-alert v-if="formError" type="error" show-icon class="mb-4!" :message="formError" />
      <a-form layout="vertical">
        <a-form-item label="Category" required v-bind="fieldProps('category')">
          <CategorySelect v-model="form.category" />
        </a-form-item>
        <a-form-item label="HSN/SAC code" required v-bind="fieldProps('hsn_sac_code')">
          <a-input v-model:value="form.hsn_sac_code" :maxlength="8" placeholder="4 to 8 digits" />
        </a-form-item>
        <a-form-item label="GST rate (%)" required v-bind="fieldProps('gst_rate')">
          <a-input v-model:value="form.gst_rate" placeholder="18.00" />
        </a-form-item>
        <a-form-item v-if="!isRentCategory" v-bind="fieldProps('is_default')"
          extra="Used for invoice lines with no HSN/SAC code. A category has one default on any date.">
          <a-space>
            <a-switch :checked="form.is_default" data-testid="default-toggle" @change="onToggleDefault" />
            <span>Default for this category</span>
          </a-space>
        </a-form-item>
        <a-form-item label="Effective from" required v-bind="fieldProps('effective_from')">
          <a-date-picker v-model:value="form.effective_from" value-format="YYYY-MM-DD" class="w-full" />
        </a-form-item>
        <a-form-item label="Effective to" v-bind="fieldProps('effective_to')"
          extra="Inclusive. Leave empty for open-ended.">
          <a-date-picker v-model:value="form.effective_to" value-format="YYYY-MM-DD" class="w-full" />
        </a-form-item>
      </a-form>
    </a-modal>

    <a-modal :open="!!promoting" title="Make default" ok-text="Make default" :confirm-loading="switching"
      @ok="makeDefault" @cancel="closePromote">
      <a-alert v-if="promoteError" type="error" show-icon class="mb-4!" :message="promoteError" />
      <p v-if="promoting">
        Lines with no code in {{ promoting.category_name }} will use {{ promoting.hsn_sac_code }}
        at {{ promoting.gst_rate }}% GST.
      </p>
      <p v-if="replaced.length">
        This replaces: {{ replaced.map(s => `${s.hsn_sac_code} (${s.gst_rate}%)`).join(', ') }}.
      </p>
      <a-alert v-if="leavesGap" type="warning" show-icon data-testid="default-gap"
        message="Some dates covered by the old default are outside this setting's dates. Those dates will have no default." />
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'
import { PlusOutlined } from '@ant-design/icons-vue'
import { useInvoiceService, asList, fetchAll } from '../../../../composables/invoiceService'
import { useInvoicePermissions } from '../../../../composables/useInvoicePermissions'
import { toInvoiceError } from '../../../../composables/useInvoiceErrors'
import { isValidOn, rangeCovers, rangesOverlap } from '../../../../composables/useHsnCodes'
import type { InvoiceCategory, TaxSetting, TaxSettingInput } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const service = useInvoiceService()
const { formatDisplayDate } = useDate()
const { can } = useInvoicePermissions()
const route = useRoute()
const router = useRouter()

const columns = [
  { title: 'Category', dataIndex: 'category_name', key: 'category_name' },
  { title: 'Channel', key: 'billing_channel' },
  { title: 'HSN/SAC', dataIndex: 'hsn_sac_code', key: 'hsn_sac_code' },
  { title: 'GST %', key: 'gst_rate' },
  { title: 'Effective from', key: 'effective_from' },
  { title: 'Effective to', key: 'effective_to' },
  ...(can('tax', 'update') || can('tax', 'delete') ? [{ title: 'Actions', key: 'actions' }] : []),
]

const rows = ref<TaxSetting[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const loading = ref(false)
const loadError = ref('')
const uncovered = ref<InvoiceCategory[]>([])
const categories = ref<InvoiceCategory[]>([])
const allSettings = ref<TaxSetting[]>([])
const settingsKnown = ref(false)
const categoryFilter = computed(() => (typeof route.query.category === 'string' ? route.query.category : null))

let requestId = 0
const loadRows = async (): Promise<void> => {
  const id = ++requestId
  loading.value = true
  loadError.value = ''
  try {
    const res = await service.listTaxSettings({
      category: categoryFilter.value ?? undefined, page: page.value, page_size: pageSize.value,
    })
    if (id !== requestId) return
    rows.value = res.results
    total.value = res.count
  } catch (err) {
    if (id === requestId) loadError.value = toInvoiceError(err).message
  } finally {
    if (id === requestId) loading.value = false
  }
}

const loadCoverage = async () => {
  try {
    categories.value = asList(await service.listCategories())
    allSettings.value = await fetchAll(q => service.listTaxSettings({ ...q, ordering: 'created_at' }))
    settingsKnown.value = true
    const today = dayjs().format('YYYY-MM-DD')
    const covered = new Set(allSettings.value.filter(s => s.is_default && isValidOn(s, today)).map(s => s.category))
    uncovered.value = categories.value.filter(c => !covered.has(c.id))
  } catch (err) {
    // Only an advisory strip: hide it rather than block the page
    console.error('Failed to check tax coverage:', err)
    uncovered.value = []
    settingsKnown.value = false
  }
}

const refresh = () => Promise.all([loadRows(), loadCoverage()])

const setFilter = (category: string | null) =>
  router.replace({ query: { ...route.query, category: category ?? undefined } })

watch(categoryFilter, () => {
  page.value = 1
  loadRows()
})

const onTableChange = (p: any) => {
  page.value = p.pageSize !== pageSize.value ? 1 : p.current
  pageSize.value = p.pageSize
  loadRows()
}

// --- modal ---
const emptyForm = () => ({
  category: null as string | null, hsn_sac_code: '', gst_rate: '', is_default: true,
  effective_from: null as string | null, effective_to: null as string | null,
})
const form = reactive(emptyForm())
const modalOpen = ref(false)
const defaultTouched = ref(false)
const editingId = ref<string | null>(null)
const saving = ref(false)
const formError = ref('')
const errors = ref<Record<string, string>>({})

const fieldProps = (name: string) =>
  errors.value[name] ? { validateStatus: 'error' as const, help: errors.value[name] } : {}

const openModal = (values: ReturnType<typeof emptyForm>, id: string | null) => {
  Object.assign(form, values)
  editingId.value = id
  defaultTouched.value = false
  errors.value = {}
  formError.value = ''
  modalOpen.value = true
}
const openCreate = (category: string | null = categoryFilter.value) => openModal({ ...emptyForm(), category }, null)
const openEdit = (s: TaxSetting) => openModal({
  category: s.category, hsn_sac_code: s.hsn_sac_code, gst_rate: s.gst_rate, is_default: s.is_default,
  effective_from: s.effective_from, effective_to: s.effective_to,
}, s.id)

const isRentCategory = computed(() =>
  categories.value.find(c => c.id === form.category)?.billing_channel === 'rent' ||
  allSettings.value.some(s => s.category === form.category && s.billing_channel === 'rent') ||
  rows.value.some(s => s.category === form.category && s.billing_channel === 'rent'))

// New settings start as the default only when the category has none for those dates
watch(() => [modalOpen.value, form.category, form.effective_from, form.effective_to, settingsKnown.value], () => {
  if (!modalOpen.value || editingId.value || defaultTouched.value || !settingsKnown.value) return
  const range = { effective_from: form.effective_from ?? dayjs().format('YYYY-MM-DD'), effective_to: form.effective_to }
  form.is_default = !allSettings.value.some(s => s.category === form.category && s.is_default && rangesOverlap(s, range))
})
const onToggleDefault = (checked: any) => {
  form.is_default = !!checked
  defaultTouched.value = true
}

const validate = () => {
  const e: Record<string, string> = {}
  const rate = form.gst_rate.trim()
  if (!form.category) e.category = 'Select a category'
  if (!/^\d{4,8}$/.test(form.hsn_sac_code.trim())) e.hsn_sac_code = 'Must be 4 to 8 digits'
  if (!/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/.test(rate)) e.gst_rate = 'Must be 0 to 100, up to 2 decimals'
  if (!form.effective_from) e.effective_from = 'Select a date'
  if (form.effective_from && form.effective_to && form.effective_to < form.effective_from) {
    e.effective_to = 'Must be on or after the start date'
  }
  errors.value = e
  return Object.keys(e).length === 0
}

const save = async () => {
  if (saving.value || !validate()) return
  saving.value = true
  formError.value = ''
  const body: TaxSettingInput = {
    category: form.category!,
    hsn_sac_code: form.hsn_sac_code.trim(),
    gst_rate: form.gst_rate.trim(),
    is_default: isRentCategory.value || form.is_default,
    effective_from: form.effective_from!,
    effective_to: form.effective_to || null,
  }
  try {
    if (editingId.value) await service.updateTaxSetting(editingId.value, body)
    else await service.createTaxSetting(body)
    message.success('Tax setting saved')
    modalOpen.value = false
    await refresh()
  } catch (err) {
    const e = toInvoiceError(err)
    errors.value = Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v.join(' ')]))
    formError.value = e.message
  } finally {
    saving.value = false
  }
}

// --- make default ---
const promoting = ref<TaxSetting | null>(null)
const replaced = ref<TaxSetting[]>([])
const switching = ref(false)
const promoteError = ref('')
const leavesGap = computed(() => !!promoting.value && replaced.value.some(s => !rangeCovers(promoting.value!, s)))

const loadReplaced = async (s: TaxSetting) =>
  (await fetchAll(q => service.listTaxSettings({ ...q, category: s.category, is_default: true, ordering: 'created_at' })))
    .filter(d => d.id !== s.id && rangesOverlap(d, s))

const askMakeDefault = async (s: TaxSetting) => {
  try {
    replaced.value = await loadReplaced(s)
    promoteError.value = ''
    promoting.value = s
  } catch (err) {
    message.error(toInvoiceError(err).message)
  }
}
const closePromote = () => { if (!switching.value) promoting.value = null }

// The old default must go off first; the other order returns TAX_SETTING_OVERLAP
const makeDefault = async () => {
  const target = promoting.value
  if (!target || switching.value) return
  switching.value = true
  promoteError.value = ''
  try {
    while (replaced.value.length) {
      await service.updateTaxSetting(replaced.value[0]!.id, { is_default: false })
      replaced.value = replaced.value.slice(1)
    }
    await service.updateTaxSetting(target.id, { is_default: true })
    message.success('Default tax setting changed')
    promoting.value = null
  } catch (err) {
    promoteError.value = `${toInvoiceError(err).message} The change is incomplete and the category may have no default. Please try again.`
  } finally {
    switching.value = false
    await refresh()
  }
}

const remove = async (id: string) => {
  try {
    await service.deleteTaxSetting(id)
    message.success('Tax setting deleted')
    if (rows.value.length === 1 && page.value > 1) page.value--
    await refresh()
  } catch (err) {
    message.error(toInvoiceError(err).message)
  }
}

onMounted(refresh)
</script>

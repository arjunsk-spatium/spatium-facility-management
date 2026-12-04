<template>
  <div class="flex flex-col gap-6">
    <a-alert v-if="loadError" type="error" show-icon :message="loadError">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
      <template #description><NuxtLink to="/invoices/recurring">Back to recurring templates</NuxtLink></template>
    </a-alert>
    <div v-else-if="!template" class="flex justify-center p-12"><a-spin size="large" /></div>

    <template v-else>
      <div class="flex flex-wrap justify-between gap-4">
        <div>
          <NuxtLink to="/invoices/recurring">← Recurring templates</NuxtLink>
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-0">{{ template.name }}</h1>
            <TemplateStatusTag :status="template.status" />
          </div>
          <p class="text-gray-500 dark:text-gray-400 mb-0">{{ summary }}</p>
        </div>
        <a-space wrap>
          <a-button v-if="template.status === 'active' && can('templates', 'pause_resume')" :disabled="!!busy" :loading="busy === 'pause'" data-testid="pause"
            @click="pause">Pause</a-button>
          <a-popconfirm v-else-if="template.status === 'paused' && can('templates', 'pause_resume')" ok-text="Resume"
            title="Missed dates are caught up on the next daily run." @confirm="resume">
            <a-button :disabled="!!busy" :loading="busy === 'resume'" data-testid="resume">Resume</a-button>
          </a-popconfirm>
          <a-button v-if="can('templates', 'update')" :disabled="!!busy" data-testid="edit" @click="startEdit">Edit</a-button>
          <a-tooltip v-if="can('templates', 'generate') && template.status === 'active'" :title="generateHint">
            <a-button :disabled="!!busy || !template.can_generate_now" :loading="busy === 'generate'"
              data-testid="generate-now" @click="generateNow">Generate now</a-button>
          </a-tooltip>
          <a-popconfirm v-if="can('templates', 'delete')" title="Delete this template? No more drafts will be created. Existing invoices are kept."
            ok-text="Delete" @confirm="remove">
            <a-button danger :disabled="!!busy" data-testid="delete">Delete</a-button>
          </a-popconfirm>
        </a-space>
      </div>

      <InvoiceErrorAlert :error="apiError" :company-id="template.company" />
      <a-alert v-for="w in template.warnings" :key="w.message" type="warning" show-icon data-testid="warning"
        :message="w.code === 'TAX_SETTING_MISSING' ? `${w.message} Drafts will wait until a tax setting exists.` : w.message">
        <template v-if="w.code === 'TAX_SETTING_MISSING' && can('tax', 'view')" #description>
          <NuxtLink :to="`/invoices/tax-settings?category=${template.category}`">Open Tax Settings</NuxtLink>
        </template>
      </a-alert>
      <a-alert v-if="overdue" type="warning" show-icon data-testid="overdue"
        :message="`The draft for ${formatDisplayDate(template.next_generation_date)} hasn't been created yet.`"
        description="It is retried on every daily run. If it stays here, check the tax settings and the client's billing state." />

      <a-card title="Details">
        <a-descriptions :column="{ xs: 1, sm: 2, lg: 3 }" size="small">
          <a-descriptions-item label="Client">{{ template.company_name }}</a-descriptions-item>
          <a-descriptions-item label="Facility">{{ template.facility_name || '—' }}</a-descriptions-item>
          <a-descriptions-item label="Category">{{ template.category_name }}</a-descriptions-item>
          <a-descriptions-item label="Period">
            {{ formatDisplayDate(template.start_date) }} – {{ formatDisplayDate(template.end_date) }}
          </a-descriptions-item>
          <a-descriptions-item label="First generation">{{ formatDisplayDate(template.first_generation_date) }}</a-descriptions-item>
          <a-descriptions-item label="Payment terms">
            {{ template.payment_terms_days == null ? 'Default' : `${template.payment_terms_days} days` }}
          </a-descriptions-item>
          <a-descriptions-item label="Drafts generated">{{ template.generated_count }}</a-descriptions-item>
        </a-descriptions>
        <a-table :columns="lineColumns" :data-source="template.lines" row-key="id" size="small" :pagination="false"
          :scroll="{ x: 'max-content' }" class="mt-4!">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'item'">
              {{ record.item }}<div class="text-gray-500 dark:text-gray-400">{{ record.description }}</div>
            </template>
            <template v-else-if="column.key === 'hsn'">{{ record.hsn_sac_code || 'Category default' }}</template>
            <MoneyText v-else-if="column.key === 'price'" :value="record.unit_price" />
          </template>
        </a-table>
        <p v-if="template.notes" class="whitespace-pre-line mt-4 mb-0">{{ template.notes }}</p>
      </a-card>

      <a-card title="Schedule">
        <a-alert v-if="scheduleError" type="error" show-icon :message="scheduleError" class="mb-4!">
          <template #action><a-button size="small" @click="loadSchedule">Retry</a-button></template>
        </a-alert>
        <a-table :columns="scheduleColumns" :data-source="schedule" row-key="sequence_index" size="small"
          :loading="scheduleLoading" :pagination="{ pageSize: 12, hideOnSinglePage: true }" :scroll="{ x: 'max-content' }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'index'">{{ record.sequence_index + 1 }}</template>
            <template v-else-if="column.key === 'date'">{{ formatDisplayDate(record.generation_date) }}</template>
            <template v-else-if="column.key === 'period'">
              {{ formatDisplayDate(record.period_from) }} – {{ formatDisplayDate(record.period_to) }}
            </template>
            <a-tag v-else-if="column.key === 'state'" :color="stateTag(record as ScheduleEntry).color">
              {{ stateTag(record as ScheduleEntry).label }}</a-tag>
            <template v-else-if="record.invoice_id">
              <NuxtLink v-if="column.key === 'invoice'" :to="`/invoices/${record.invoice_id}`">
                {{ record.invoice_number || 'Draft' }}</NuxtLink>
              <InvoiceStatusTag v-else :status="record.invoice_status" />
            </template>
          </template>
        </a-table>
        <p class="text-sm text-gray-500 dark:text-gray-400 mt-2 mb-0">
          The last, shorter period is not pro-rated. Edit that draft if needed. Its draft is created soon after that period ends.
        </p>
      </a-card>

      <a-drawer v-model:open="editOpen" title="Edit template" width="min(1000px, 100vw)" :mask-closable="false" destroy-on-close>
        <RecurringTemplateForm v-if="editOpen" :template="template" @saved="onSaved" @cancel="editOpen = false" />
      </a-drawer>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../../../composables/invoiceService'
import { useInvoicePermissions } from '../../../../composables/useInvoicePermissions'
import { toInvoiceError, type InvoiceApiError } from '../../../../composables/useInvoiceErrors'
import type { RecurringTemplate, ScheduleEntry } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const service = useInvoiceService()
const { formatDisplayDate, toApiDate } = useDate()
const { can } = useInvoicePermissions()
const id = useRoute().params.id as string

const template = ref<RecurringTemplate | null>(null)
const schedule = ref<ScheduleEntry[]>([])
const scheduleLoading = ref(false)
const scheduleError = ref('')
const loadError = ref('')
const apiError = ref<InvoiceApiError | null>(null)
const editOpen = ref(false)
const busy = ref<'pause' | 'resume' | 'generate' | 'delete' | null>(null)

const today = toApiDate(new Date())
const overdue = computed(() => {
  const t = template.value
  return t?.status === 'active' && !!t.next_generation_date && t.next_generation_date < today
})
const summary = computed(() => {
  const t = template.value!
  return [t.frequency_display, t.next_generation_date && `Next run ${formatDisplayDate(t.next_generation_date)}`]
    .filter(Boolean).join(' · ')
})

const generateHint = computed(() => {
  const t = template.value!
  if (!t.next_period_from) return undefined
  if (!t.can_generate_now) return `The next period starts on ${formatDisplayDate(t.next_period_from)}.`
  if (t.next_generation_date && t.next_generation_date > today) {
    return `Creates the draft for ${formatDisplayDate(t.next_period_from)} – ${formatDisplayDate(t.next_period_to)} now, dated today.`
  }
  return undefined
})

const lineColumns = [
  { title: 'Item', key: 'item' }, { title: 'HSN/SAC', key: 'hsn' },
  { title: 'Quantity', dataIndex: 'quantity', key: 'quantity', align: 'right' as const },
  { title: 'Unit price', key: 'price', align: 'right' as const },
]
const scheduleColumns = [
  { title: '#', key: 'index' }, { title: 'Generation date', key: 'date' }, { title: 'Period', key: 'period' },
  { title: 'State', key: 'state' }, { title: 'Invoice', key: 'invoice' }, { title: 'Invoice status', key: 'status' },
]

const stateTag = (e: ScheduleEntry) => {
  if (e.state === 'generated') return { color: 'green', label: 'Generated' }
  // The API calls the next run "due" even when its date is in the future
  if (e.state === 'due') return e.generation_date <= today ? { color: 'orange', label: 'Due' } : { color: 'blue', label: 'Next' }
  // Already run, but its draft is gone
  if (e.sequence_index < (template.value?.next_sequence_index ?? 0)) return { color: 'default', label: 'Draft deleted' }
  return { color: 'default', label: 'Upcoming' }
}

const loadSchedule = async () => {
  scheduleLoading.value = true
  scheduleError.value = ''
  try {
    schedule.value = await service.getTemplateSchedule(id)
  } catch (err) {
    scheduleError.value = toInvoiceError(err).message
  } finally {
    scheduleLoading.value = false
  }
}

const load = async () => {
  loadError.value = ''
  try {
    template.value = await service.getTemplate(id)
  } catch (err) {
    const e = toInvoiceError(err)
    loadError.value = e.status === 404 ? 'This recurring template was not found. It may have been deleted.' : e.message
    return
  }
  await loadSchedule()
}

const run = async (kind: NonNullable<typeof busy.value>, action: () => Promise<void>) => {
  if (busy.value) return
  busy.value = kind
  apiError.value = null
  try {
    await action()
  } catch (err) {
    const e = toInvoiceError(err)
    // Not a failure: the next period simply hasn't started
    if (e.code === 'RECURRING_PERIOD_NOT_STARTED') message.info(e.message)
    // Someone else changed it: show the message and the current state
    else if (['TEMPLATE_NOT_ACTIVE', 'TEMPLATE_NOT_PAUSED', 'TEMPLATE_COMPLETED'].includes(e.code)) {
      message.error(e.message)
      await load()
    } else apiError.value = e
  } finally {
    busy.value = null
  }
}

const pause = () => run('pause', async () => {
  template.value = await service.pauseTemplate(id)
  message.success('Template paused')
  await loadSchedule()
})
const resume = () => run('resume', async () => {
  template.value = await service.resumeTemplate(id)
  message.success('Template resumed')
  await loadSchedule()
})
const generateNow = () => run('generate', async () => {
  const res = await service.generateNow(id)   // a refusal is thrown with its reason; run() shows it
  template.value = res.template
  message.success(res.message || `${res.invoices.length} draft(s) generated.`)
  await loadSchedule()
})
const remove = () => run('delete', async () => {
  await service.deleteTemplate(id)
  message.success('Template deleted')
  await navigateTo('/invoices/recurring')
})

const startEdit = () => {
  apiError.value = null
  editOpen.value = true
}
const onSaved = (updated: RecurringTemplate) => {
  template.value = updated
  editOpen.value = false
  message.success('Template saved')
  return loadSchedule()
}

onMounted(load)
</script>

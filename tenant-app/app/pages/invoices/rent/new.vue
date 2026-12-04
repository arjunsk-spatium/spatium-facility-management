<template>
  <div class="flex flex-col gap-6">
    <div>
      <NuxtLink to="/invoices">← Invoices</NuxtLink>
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">New rent invoice</h1>
    </div>
    <a-steps :current="step" :items="[{ title: 'Client and termsheet' }, { title: 'Period and charges' }, { title: 'Review' }]" />
    <InvoiceErrorAlert :error="apiError" rent :facility-id="termsheet?.facility" />

    <a-card v-if="step === 0">
      <div class="max-w-md mb-4">
        <CompanySelect :model-value="company" @update:model-value="pickCompany" />
      </div>
      <div v-if="loading" class="flex justify-center p-6"><a-spin /></div>
      <a-alert v-else-if="loadError" type="error" show-icon :message="loadError">
        <template v-if="company" #action><a-button size="small" @click="selectCompany(company)">Retry</a-button></template>
      </a-alert>
      <a-empty v-else-if="company && !termsheets.length" description="No active termsheet for this client">
        <NuxtLink v-if="can('termsheet', 'create')" :to="`/invoices/termsheets/new?company=${company}`"><a-button>Create termsheet</a-button></NuxtLink>
      </a-empty>
      <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <a-card v-for="t in termsheets" :key="t.id" size="small" data-testid="termsheet">
          <div class="flex justify-between items-start gap-2">
            <div class="font-semibold">{{ t.facility_name }} · v{{ t.version }}</div>
            <TermsheetStatusTag :status="t.status" />
          </div>
          <p class="text-sm text-gray-500 dark:text-gray-400">{{ dates(t) }}</p>
          <CurrentRatesCard :rates="t.current_rates" />
          <a-button type="primary" class="mt-3!" @click="selectTermsheet(t)">Select</a-button>
        </a-card>
      </div>
    </a-card>

    <a-card v-else-if="step === 1 && termsheet">
      <p class="font-semibold">{{ termsheet.company_name }} · {{ termsheet.facility_name }} · v{{ termsheet.version }}</p>
      <a-form layout="vertical" class="max-w-2xl">
        <a-form-item label="Billing period" required v-bind="field('period')"
          :extra="`Any range is allowed; it's clipped to the agreement (${dates(termsheet)}) and split by calendar month.`">
          <a-range-picker v-model:value="form.period" value-format="YYYY-MM-DD" class="w-full" />
        </a-form-item>
        <a-form-item label="Charges" required v-bind="field('charges')">
          <a-checkbox v-model:checked="form.include_rent">Rent</a-checkbox>
          <a-tooltip :title="hasParking ? '' : 'This termsheet has no parking slots'">
            <a-checkbox v-model:checked="form.include_parking" :disabled="!hasParking">Parking</a-checkbox>
          </a-tooltip>
        </a-form-item>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
          <a-form-item label="Invoice date" required v-bind="field('invoice_date')">
            <a-date-picker v-model:value="form.invoice_date" value-format="YYYY-MM-DD" :allow-clear="false" class="w-full" />
          </a-form-item>
          <a-form-item label="Due date" v-bind="field('due_date')">
            <a-date-picker v-model:value="form.due_date" value-format="YYYY-MM-DD" class="w-full"
              placeholder="Invoice date + payment terms" />
          </a-form-item>
        </div>
        <a-form-item label="Override place of supply" v-bind="field('place_of_supply_state')">
          <StateSelect v-model="form.place_of_supply_state"
            :placeholder="termsheet.facility_state ? `Facility's state: ${termsheet.facility_state.name}` : `Facility's state`" />
        </a-form-item>
        <a-form-item label="Notes" v-bind="field('notes')"><a-textarea v-model:value="form.notes" :rows="3" /></a-form-item>
        <a-space>
          <a-button @click="step = 0">Back</a-button>
          <a-button type="primary" :loading="previewing" data-testid="preview" @click="runPreview">Preview</a-button>
        </a-space>
      </a-form>
    </a-card>

    <template v-else-if="step === 2 && preview">
      <InvoicePartiesCard :invoice="preview" />
      <a-card>
        <InvoiceLinesTable :lines="preview.lines" :is-intra-state="preview.is_intra_state" class="mb-6!" />
        <InvoiceTotals :invoice="preview" />
      </a-card>
      <a-space>
        <a-button :disabled="creating" @click="step = 1">Back</a-button>
        <a-button type="primary" :loading="creating" data-testid="create" @click="create">Create draft</a-button>
      </a-space>
    </template>
  </div>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'
import { fetchAll, useInvoiceService } from '../../../../composables/invoiceService'
import { useInvoicePermissions } from '../../../../composables/useInvoicePermissions'
import { toInvoiceError, type InvoiceApiError } from '../../../../composables/useInvoiceErrors'
import type { InvoiceDetail, RentInvoiceRequest, Termsheet } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const service = useInvoiceService()
const { formatDisplayDate } = useDate()
const { can } = useInvoicePermissions()
const route = useRoute()

const step = ref(0)
const apiError = ref<InvoiceApiError | null>(null)

// --- step 1 ---
const company = ref<string | null>(null)
const termsheets = ref<Termsheet[]>([])
const termsheet = ref<Termsheet | null>(null)
const loading = ref(false)
const loadError = ref('')

const dates = (t: Termsheet) =>
  `${formatDisplayDate(t.rent_start_date)} → ${t.rent_end_date ? formatDisplayDate(t.rent_end_date) : 'open'}`
// A superseded version still bills the dates it covered
const billable = (t: Termsheet) => t.status === 'active' || t.status === 'superseded'

const selectCompany = async (id: string | null) => {
  company.value = id
  termsheets.value = []
  loadError.value = ''
  if (!id) { loading.value = false; return }
  loading.value = true
  try {
    const all = await fetchAll(q => service.listTermsheets({ ...q, company: id }))
    if (company.value === id) termsheets.value = all.filter(billable)
  } catch (err) {
    if (company.value === id) loadError.value = toInvoiceError(err).message
  } finally {
    if (company.value === id) loading.value = false
  }
}

const pickCompany = (id: string | null) => {
  apiError.value = null
  return selectCompany(id)
}

// --- step 2 ---
const form = reactive({
  period: null as [string, string] | null,
  include_rent: true, include_parking: false,
  invoice_date: dayjs().format('YYYY-MM-DD'), due_date: null as string | null,
  notes: '', place_of_supply_state: null as string | null,
})
const errors = ref<Record<string, string>>({})
const field = (name: string) =>
  errors.value[name] ? { validateStatus: 'error' as const, help: errors.value[name] } : {}
const hasParking = computed(() =>
  !!termsheet.value && (termsheet.value.four_wheeler_slots > 0 || termsheet.value.two_wheeler_slots > 0))

const selectTermsheet = (t: Termsheet) => {
  if (termsheet.value?.id !== t.id) {
    termsheet.value = t
    Object.assign(form, { period: null, include_rent: true, include_parking: hasParking.value, place_of_supply_state: null })
  }
  apiError.value = null
  errors.value = {}
  step.value = 1
}

const body = (): RentInvoiceRequest => ({
  termsheet_id: termsheet.value!.id,
  period_from: form.period![0], period_to: form.period![1],
  include_rent: form.include_rent, include_parking: form.include_parking && hasParking.value,
  invoice_date: form.invoice_date,
  ...(form.due_date ? { due_date: form.due_date } : {}),
  ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
  ...(form.place_of_supply_state ? { place_of_supply_state: form.place_of_supply_state } : {}),
})

const preview = ref<InvoiceDetail | null>(null)
const previewing = ref(false)
const creating = ref(false)
let previewId = 0

// Any input change makes the preview stale, including one still loading
watch([form, () => termsheet.value?.id], () => {
  previewId++
  preview.value = null
  previewing.value = false
  if (step.value === 2) step.value = 1
}, { flush: 'sync' })

const validate = () => {
  const e: Record<string, string> = {}
  if (!form.period?.[0] || !form.period[1]) e.period = 'Select the billing period'
  if (!form.include_rent && !(form.include_parking && hasParking.value)) e.charges = 'Select rent, parking or both'
  if (form.due_date && form.due_date < form.invoice_date) e.due_date = 'Must be on or after the invoice date'
  errors.value = e
  return !Object.keys(e).length
}

const fail = (err: unknown) => {
  const e = toInvoiceError(err)
  apiError.value = e
  errors.value = Object.fromEntries(Object.entries(e.fields).map(([k, v]) =>
    [k === 'period_from' || k === 'period_to' ? 'period' : k, v.join(' ')]))
  step.value = 1
}

const runPreview = async () => {
  if (previewing.value) return
  apiError.value = null
  if (!validate()) return
  const id = ++previewId
  previewing.value = true
  try {
    const result = await service.previewRentInvoice(body())
    if (id !== previewId) return
    preview.value = result
    step.value = 2
  } catch (err) {
    if (id === previewId) fail(err)
  } finally {
    if (id === previewId) previewing.value = false
  }
}

const create = async () => {
  if (creating.value || !preview.value) return
  creating.value = true
  apiError.value = null
  try {
    const invoice = await service.createRentInvoice(body())
    message.success('Draft created')
    await navigateTo(`/invoices/${invoice.id}`)
  } catch (err) {
    fail(err)
  } finally {
    creating.value = false
  }
}

onMounted(async () => {
  const id = route.query.termsheet
  if (typeof id !== 'string' || !id) return
  loading.value = true
  try {
    const t = await service.getTermsheet(id)
    if (company.value) return   // a client was picked while this loaded
    if (billable(t)) {
      selectTermsheet(t)
      void selectCompany(t.company)   // so "Back" shows this client's termsheets
    } else {
      loadError.value = `This termsheet is ${t.status} and can't be billed. Select a client to choose another.`
    }
  } catch (err) {
    if (!company.value) loadError.value = toInvoiceError(err).message
  } finally {
    if (!company.value) loading.value = false
  }
})
</script>

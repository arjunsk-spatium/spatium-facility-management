<template>
  <a-form layout="vertical" class="flex flex-col gap-4">
    <InvoiceErrorAlert :error="apiError" :company-id="form.company" />
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4">
      <a-form-item label="Name" required v-bind="field('name')">
        <a-input v-model:value="form.name" :maxlength="150" />
      </a-form-item>
      <a-form-item label="Client" required v-bind="field('company')">
        <CompanySelect :model-value="form.company" :disabled="isLocked('company')" @update:model-value="setCompany" />
      </a-form-item>
      <a-form-item label="Facility" v-bind="field('facility')">
        <CompanyFacilitySelect v-model="form.facility" :company="form.company" placeholder="No facility" />
      </a-form-item>
      <a-form-item label="Category" required v-bind="field('category')">
        <CategorySelect v-model="form.category" channel="general" :disabled="isLocked('category')" />
      </a-form-item>
      <a-form-item label="Frequency" required class="lg:col-span-2" v-bind="field('recurrences_per_year')">
        <a-radio-group v-model:value="form.recurrences_per_year" :options="FREQUENCIES"
          :disabled="isLocked('recurrences_per_year')" />
      </a-form-item>
      <a-form-item label="Start date" required v-bind="field('start_date')">
        <a-date-picker v-model:value="form.start_date" value-format="YYYY-MM-DD" class="w-full" :disabled="isLocked('start_date')" />
      </a-form-item>
      <a-form-item label="End date" required v-bind="field('end_date')"
        :extra="template?.status === 'completed' ? 'Extending the end date reopens this template.' : undefined">
        <a-date-picker v-model:value="form.end_date" value-format="YYYY-MM-DD" class="w-full" />
      </a-form-item>
      <a-form-item label="First generation date" required v-bind="field('first_generation_date')"
        extra="When the first draft is created. It is also that draft's invoice date.">
        <a-date-picker v-model:value="form.first_generation_date" value-format="YYYY-MM-DD" class="w-full"
          :disabled="isLocked('first_generation_date')" />
      </a-form-item>
      <a-form-item label="Payment terms (days)" v-bind="field('payment_terms_days')">
        <a-input-number v-model:value="form.payment_terms_days" :min="0" :max="3650" :precision="0" style="width: 100%"
          placeholder="Default" />
      </a-form-item>
      <a-form-item label="Bank account" v-bind="field('bank_account')">
        <BankAccountSelect v-model="form.bank_account" />
      </a-form-item>
      <a-form-item label="Place of supply" v-bind="field('place_of_supply_state')">
        <StateSelect v-model="form.place_of_supply_state" placeholder="Client's billing state" />
      </a-form-item>
    </div>
    <GeneralLinesEditor :lines="form.lines" :errors="errors.lines" :date="taxDate" :category="form.category" />
    <a-form-item label="Notes" v-bind="field('notes')">
      <a-textarea v-model:value="form.notes" :rows="3" />
    </a-form-item>

    <a-card v-if="preview.runs.length" size="small" title="Preview" data-testid="schedule-preview">
      <a-table :columns="previewColumns" :data-source="preview.runs" row-key="index" size="small" :pagination="false"
        :scroll="{ x: 'max-content' }">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'index'">{{ record.index + 1 }}</template>
          <template v-else-if="column.key === 'date'">{{ formatDisplayDate(record.generation_date) }}</template>
          <template v-else>{{ formatDisplayDate(record.period_from) }} – {{ formatDisplayDate(record.period_to) }}</template>
        </template>
      </a-table>
      <p class="text-sm text-gray-500 dark:text-gray-400 mt-2 mb-0">
        <template v-if="preview.more">More runs follow. </template>A shorter last period is not pro-rated.
      </p>
    </a-card>

    <div class="flex justify-end gap-2">
      <a-button @click="emit('cancel')">Cancel</a-button>
      <a-button type="primary" :loading="saving" data-testid="save-template" @click="save">
        {{ template ? 'Save changes' : 'Create template' }}
      </a-button>
    </div>
  </a-form>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError, type InvoiceApiError } from '../../composables/useInvoiceErrors'
import { hasErrors, type GeneralFormErrors } from '../../composables/useGeneralInvoiceForm'
import { templateTaxDate } from '../../composables/useHsnCodes'
import {
  FREQUENCIES, LOCKED_FIELDS, buildRecurring, buildRecurringPatch, isTemplateLocked, previewSchedule,
  recurringApiErrors, toRecurringForm, validateRecurring,
} from '../../composables/useRecurringForm'
import type { RecurringTemplate } from '../../composables/invoiceTypes'

const props = defineProps<{ template?: RecurringTemplate }>()
const emit = defineEmits<{ saved: [template: RecurringTemplate]; cancel: [] }>()

const service = useInvoiceService()
const { formatDisplayDate } = useDate()
const form = reactive(toRecurringForm(props.template))
const errors = ref<GeneralFormErrors>({ header: {}, lines: [] })
const apiError = ref<InvoiceApiError | null>(null)
const saving = ref(false)

const locked = ref<string[]>(isTemplateLocked(props.template) ? [...LOCKED_FIELDS] : [])
const isLocked = (name: string) => locked.value.includes(name)

const field = (name: string) => ({
  ...(errors.value.header[name] ? { validateStatus: 'error' as const, help: errors.value.header[name] } : {}),
  ...(isLocked(name) ? { tooltip: 'Locked because drafts have already been generated' } : {}),
})

const previewColumns = [
  { title: '#', key: 'index' }, { title: 'Generation date', key: 'date' }, { title: 'Period', key: 'period' },
]
const preview = computed(() => previewSchedule(form))
// Once drafts exist, the next one decides which tax settings apply
const taxDate = computed(() =>
  props.template && locked.value.length ? templateTaxDate(props.template) : form.first_generation_date)

const setCompany = (id: string | null) => Object.assign(form, { company: id, facility: null })
watch(() => form.start_date, (start) => { if (start && !form.first_generation_date) form.first_generation_date = start })
// Row errors are matched by position: drop them when rows are added or removed
watch(() => form.lines.length, () => { errors.value = { ...errors.value, lines: [] } })

const save = async () => {
  if (saving.value) return
  apiError.value = null
  errors.value = validateRecurring(form)
  if (hasErrors(errors.value)) return
  saving.value = true
  try {
    if (!props.template) return emit('saved', await service.createTemplate(buildRecurring(form)))
    const patch = buildRecurringPatch(form, props.template)
    if (!Object.keys(patch).length) return emit('cancel')
    emit('saved', await service.updateTemplate(props.template.id, patch))
  } catch (err) {
    const e = toInvoiceError(err)
    errors.value = recurringApiErrors(form, e)
    apiError.value = e.code === 'VALIDATION_ERROR' && hasErrors(errors.value)
      ? { ...e, message: 'Please check the highlighted fields.', fields: {} }
      : e
    if (e.code === 'TEMPLATE_FIELD_LOCKED' && props.template) {
      // A draft was generated meanwhile: put the locked values back so the rest can still be saved
      const original = toRecurringForm(props.template) as Record<string, any>
      const restoreFacility = form.company !== original.company
      // Line codes belong to the category, so they go back with it
      if (form.category !== original.category) form.lines = original.lines
      locked.value = [...new Set([...LOCKED_FIELDS, ...(e.details.fields ?? [])])]
      for (const k of locked.value) if (k in original) (form as any)[k] = original[k]
      if (restoreFacility) form.facility = original.facility
    }
  } finally {
    saving.value = false
  }
}
</script>

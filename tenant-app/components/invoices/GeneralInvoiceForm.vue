<template>
  <a-form layout="vertical" class="flex flex-col gap-4">
    <InvoiceErrorAlert :error="apiError" :company-id="form.company" />
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-4">
      <a-form-item label="Client" required v-bind="field('company')">
        <CompanySelect :model-value="form.company" @update:model-value="setCompany" />
      </a-form-item>
      <a-form-item label="Facility" v-bind="field('facility')">
        <CompanyFacilitySelect v-model="form.facility" :company="form.company" placeholder="No facility" />
      </a-form-item>
      <a-form-item label="Bank account" v-bind="field('bank_account')">
        <BankAccountSelect v-model="form.bank_account" />
      </a-form-item>
      <a-form-item label="Invoice date" required v-bind="field('invoice_date')">
        <a-date-picker v-model:value="form.invoice_date" value-format="YYYY-MM-DD" :allow-clear="false" class="w-full" />
      </a-form-item>
      <a-form-item label="Due date" v-bind="field('due_date')"
        :extra="invoice ? 'Moves with the invoice date unless you change it.' : undefined">
        <a-date-picker v-model:value="form.due_date" value-format="YYYY-MM-DD" class="w-full"
          :placeholder="invoice ? 'No due date' : 'Invoice date + payment terms'" />
      </a-form-item>
      <a-form-item label="Place of supply" v-bind="field('place_of_supply_state')">
        <StateSelect v-model="form.place_of_supply_state" placeholder="Client's billing state" />
      </a-form-item>
      <a-form-item label="Period from" v-bind="field('period')">
        <a-date-picker v-model:value="form.period_from" value-format="YYYY-MM-DD" class="w-full" />
      </a-form-item>
      <a-form-item label="Period to" :validate-status="errors.header.period ? 'error' : undefined">
        <a-date-picker v-model:value="form.period_to" value-format="YYYY-MM-DD" class="w-full" />
      </a-form-item>
    </div>
    <GeneralLinesEditor :lines="form.lines" :errors="errors.lines" :date="form.invoice_date" />
    <a-form-item label="Notes" v-bind="field('notes')">
      <a-textarea v-model:value="form.notes" :rows="3" />
    </a-form-item>
    <p class="text-sm text-gray-500 dark:text-gray-400">GST and totals are calculated when the draft is saved.</p>
    <div class="flex justify-end gap-2">
      <a-button @click="emit('cancel')">Cancel</a-button>
      <a-button type="primary" :loading="saving" data-testid="save-general" @click="save">
        {{ invoice ? 'Save changes' : 'Create draft' }}
      </a-button>
    </div>
  </a-form>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError, isStaleInvoice, type InvoiceApiError } from '../../composables/useInvoiceErrors'
import {
  buildConsumption, buildGeneralPatch, generalApiErrors, hasErrors, toGeneralForm, validateGeneralForm,
  type GeneralFormErrors,
} from '../../composables/useGeneralInvoiceForm'
import type { InvoiceDetail } from '../../composables/invoiceTypes'

// With `invoice` it edits that draft; without, it creates a consumption draft
const props = defineProps<{ invoice?: InvoiceDetail }>()
const emit = defineEmits<{ saved: [invoice: InvoiceDetail]; stale: [error: InvoiceApiError]; cancel: [] }>()

const service = useInvoiceService()
const form = reactive(toGeneralForm(props.invoice))
const errors = ref<GeneralFormErrors>({ header: {}, lines: [] })
const apiError = ref<InvoiceApiError | null>(null)
const saving = ref(false)

const field = (name: string) =>
  errors.value.header[name] ? { validateStatus: 'error' as const, help: errors.value.header[name] } : {}

const setCompany = (id: string | null) => Object.assign(form, { company: id, facility: null })

// Row errors are matched by position: drop them when rows are added or removed
watch(() => form.lines.length, () => { errors.value = { ...errors.value, lines: [] } })

const save = async () => {
  if (saving.value) return
  apiError.value = null
  errors.value = validateGeneralForm(form, props.invoice)
  if (hasErrors(errors.value)) return
  saving.value = true
  try {
    if (!props.invoice) return emit('saved', await service.createConsumptionInvoice(buildConsumption(form)))
    const patch = buildGeneralPatch(form, props.invoice)
    if (!Object.keys(patch).length) return emit('cancel')
    emit('saved', await service.updateDraft(props.invoice.id!, patch))
  } catch (err) {
    const e = toInvoiceError(err)
    if (isStaleInvoice(e)) return emit('stale', e)
    errors.value = generalApiErrors(form, e)
    // Every message is already on its field, so don't repeat the API's raw text
    apiError.value = e.code === 'VALIDATION_ERROR' && hasErrors(errors.value)
      ? { ...e, message: 'Please check the highlighted fields.', fields: {} }
      : e
  } finally {
    saving.value = false
  }
}
</script>

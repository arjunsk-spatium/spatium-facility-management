<template>
  <a-modal :open="open" title="New version" ok-text="Create version" :confirm-loading="saving" :width="760"
    @ok="create" @cancel="emit('update:open', false)">
    <a-alert type="info" show-icon class="mb-4!"
      :message="`Creates a new draft. Activating it marks v${termsheet.version} superseded and ends it the day before the new start date.`" />
    <TermsheetErrorAlert :error="apiError" class="mb-4!" />
    <a-form layout="vertical">
      <TermsFields :form="form" :errors="errors" :show-charges="changeCharges">
        <a-form-item extra="When off, charges are copied: escalation dates are kept and slabs are trimmed to the new dates.">
          <a-checkbox :checked="changeCharges" :disabled="needsCharges" data-testid="change-charges"
            @change="(e: any) => setChangeCharges(e.target.checked)">
            Change charges
          </a-checkbox>
        </a-form-item>
      </TermsFields>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../../composables/invoiceService'
import { toInvoiceError, type InvoiceApiError } from '../../../composables/useInvoiceErrors'
import {
  activeChargeTypes, buildCharges, chargesForNewVersion, chargesToForm, termsheetFieldErrors, validateTerms,
} from '../../../composables/useTermsheetForm'
import type { Termsheet, TermsheetInput } from '../../../composables/invoiceTypes'

const props = defineProps<{ open: boolean; termsheet: Termsheet }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; created: [termsheet: Termsheet] }>()
const { newTermsheetVersion } = useInvoiceService()

const initial = () => ({
  rent_start_date: null as string | null,
  rent_end_date: props.termsheet.rent_end_date,
  four_wheeler_slots: props.termsheet.four_wheeler_slots as number | null,
  two_wheeler_slots: props.termsheet.two_wheeler_slots as number | null,
  charges: chargesToForm(props.termsheet.charges),
})
const form = reactive(initial())
const changeCharges = ref(false)
const errors = ref<Record<string, string>>({})
const apiError = ref<InvoiceApiError | null>(null)
const saving = ref(false)

watch(() => props.open, (open) => {
  if (!open) return
  Object.assign(form, initial())
  changeCharges.value = false
  errors.value = {}
  apiError.value = null
}, { immediate: true })

// Slots added for a charge the current version doesn't have: there is nothing to copy
const needsCharges = computed(() =>
  activeChargeTypes(form).some(t => !props.termsheet.charges.some(c => c.charge_type === t)))

let prefilled = ''
const prefillCharges = () => {
  form.charges = chargesForNewVersion(props.termsheet, form.rent_start_date ?? props.termsheet.rent_start_date, form.rent_end_date)
  prefilled = JSON.stringify(form.charges)
}
const setChangeCharges = (on: boolean) => {
  changeCharges.value = on
  if (on) prefillCharges()
}
// Re-trim slabs to new dates until the user edits the charges
watch(() => [form.rent_start_date, form.rent_end_date], () => {
  if (changeCharges.value && JSON.stringify(form.charges) === prefilled) prefillCharges()
})
watch(needsCharges, (needed) => { if (needed && !changeCharges.value) setChangeCharges(true) })

const validate = () => {
  const e = validateTerms(form)
  if (!changeCharges.value) for (const t of ['rent', 'parking_4w', 'parking_2w']) delete e[t]
  if (form.rent_start_date && form.rent_start_date <= props.termsheet.rent_start_date) {
    e.rent_start_date = 'Must be after the current version\'s start date'
  }
  errors.value = e
  return Object.keys(e).length === 0
}

const create = async () => {
  if (saving.value || !validate()) return
  const t = props.termsheet
  const body: TermsheetInput = { rent_start_date: form.rent_start_date! }
  if (form.rent_end_date !== t.rent_end_date) body.rent_end_date = form.rent_end_date
  if ((form.four_wheeler_slots ?? 0) !== t.four_wheeler_slots) body.four_wheeler_slots = form.four_wheeler_slots ?? 0
  if ((form.two_wheeler_slots ?? 0) !== t.two_wheeler_slots) body.two_wheeler_slots = form.two_wheeler_slots ?? 0
  if (changeCharges.value) body.charges = buildCharges(form)
  saving.value = true
  apiError.value = null
  try {
    const created = await newTermsheetVersion(t.id, body)
    emit('update:open', false)
    emit('created', created)
  } catch (err) {
    apiError.value = toInvoiceError(err)
    errors.value = termsheetFieldErrors(apiError.value)
  } finally {
    saving.value = false
  }
}
</script>

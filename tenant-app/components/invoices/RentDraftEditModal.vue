<template>
  <a-modal :open="open" title="Edit rent draft" ok-text="Save" :confirm-loading="saving" :mask-closable="false"
    @ok="save" @cancel="emit('update:open', false)">
    <InvoiceErrorAlert :error="apiError" rent :facility-id="invoice.facility" class="mb-4!" />
    <a-form layout="vertical">
      <a-form-item label="Invoice date" required v-bind="field('invoice_date')"
        extra="Changing only the invoice date moves the due date by the same number of days and re-applies tax rates for the new date.">
        <a-date-picker v-model:value="form.invoice_date" value-format="YYYY-MM-DD" :allow-clear="false" class="w-full" />
      </a-form-item>
      <a-form-item label="Due date" v-bind="field('due_date')">
        <a-date-picker v-model:value="form.due_date" value-format="YYYY-MM-DD" class="w-full" placeholder="No due date" />
      </a-form-item>
      <a-form-item label="Place of supply override" v-bind="field('place_of_supply_state')">
        <StateSelect v-model="form.place_of_supply_state" placeholder="Computed from the facility" />
        <a-button v-if="form.place_of_supply_state" type="link" size="small" class="px-0"
          @click="form.place_of_supply_state = null">Use computed place of supply</a-button>
      </a-form-item>
      <a-form-item label="Notes" v-bind="field('notes')"><a-textarea v-model:value="form.notes" :rows="3" /></a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError, isStaleInvoice, type InvoiceApiError } from '../../composables/useInvoiceErrors'
import type { InvoiceDetail, RentDraftPatch } from '../../composables/invoiceTypes'

const props = defineProps<{ open: boolean; invoice: InvoiceDetail }>()
const emit = defineEmits<{ 'update:open': [open: boolean]; saved: [invoice: InvoiceDetail]; stale: [error: InvoiceApiError] }>()

const service = useInvoiceService()
const values = () => ({
  invoice_date: props.invoice.invoice_date,
  due_date: props.invoice.due_date,
  notes: props.invoice.notes,
  place_of_supply_state: props.invoice.place_of_supply_overridden ? props.invoice.place_of_supply?.id ?? null : null,
})
const form = reactive(values())
const errors = ref<Record<string, string>>({})
const apiError = ref<InvoiceApiError | null>(null)
const saving = ref(false)

const field = (name: string) =>
  errors.value[name] ? { validateStatus: 'error' as const, help: errors.value[name] } : {}

watch(() => props.open, (open) => {
  if (!open) return
  Object.assign(form, values())
  errors.value = {}
  apiError.value = null
})

const save = async () => {
  if (saving.value) return
  const before = values() as Record<string, any>
  const patch = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== before[k])) as RentDraftPatch
  errors.value = {}
  apiError.value = null
  if (patch.due_date && patch.due_date < form.invoice_date) {
    errors.value = { due_date: 'Must be on or after the invoice date' }
    return
  }
  if (!Object.keys(patch).length) return emit('update:open', false)
  saving.value = true
  try {
    const invoice = await service.updateDraft(props.invoice.id!, patch)
    emit('update:open', false)
    emit('saved', invoice)
  } catch (err) {
    const e = toInvoiceError(err)
    if (isStaleInvoice(e)) return emit('stale', e)
    apiError.value = e.code === 'VALIDATION_ERROR' ? { ...e, fields: {} } : e
    errors.value = Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v.join(' ')]))
  } finally {
    saving.value = false
  }
}
</script>

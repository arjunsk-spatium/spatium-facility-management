<template>
  <a-modal :open="open" :title="`Cancel ${invoice.display_number}?`" ok-text="Cancel invoice" cancel-text="Keep invoice"
    :ok-button-props="{ danger: true }" :cancel-button-props="{ disabled: saving }" :confirm-loading="saving"
    :mask-closable="false" :closable="!saving" :keyboard="!saving" @ok="save" @cancel="emit('update:open', false)">
    <InvoiceErrorAlert :error="apiError" class="mb-4!" />
    <p>The invoice keeps its number, which is never reused, and its PDF is marked CANCELLED. This can't be undone.</p>
    <a-form layout="vertical">
      <a-form-item label="Reason" required :validate-status="reasonError ? 'error' : undefined" :help="reasonError || undefined">
        <a-textarea v-model:value="reason" :rows="3" placeholder="Why is this invoice being cancelled?"
          data-testid="cancel-reason" @change="reasonError = ''" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError, isStaleInvoice, type InvoiceApiError } from '../../composables/useInvoiceErrors'
import type { InvoiceDetail } from '../../composables/invoiceTypes'

const MIN_REASON = 5 // mirrors the backend

const props = defineProps<{ open: boolean; invoice: InvoiceDetail }>()
const emit = defineEmits<{ 'update:open': [open: boolean]; cancelled: [invoice: InvoiceDetail]; stale: [error: InvoiceApiError] }>()

const service = useInvoiceService()
const reason = ref('')
const reasonError = ref('')
const apiError = ref<InvoiceApiError | null>(null)
const saving = ref(false)

watch(() => props.open, (open) => {
  if (!open) return
  reason.value = ''
  reasonError.value = ''
  apiError.value = null
})

const save = async () => {
  if (saving.value) return
  const text = reason.value.trim()
  apiError.value = null
  reasonError.value = text.length < MIN_REASON ? `Enter a reason of at least ${MIN_REASON} characters` : ''
  if (reasonError.value) return
  saving.value = true
  try {
    const invoice = await service.cancelInvoice(props.invoice.id!, text)
    emit('update:open', false)
    emit('cancelled', invoice)
  } catch (err) {
    const e = toInvoiceError(err)
    if (isStaleInvoice(e)) return emit('stale', e)
    if (e.code === 'CANCEL_REASON_REQUIRED') reasonError.value = e.message
    else apiError.value = e
  } finally {
    saving.value = false
  }
}
</script>

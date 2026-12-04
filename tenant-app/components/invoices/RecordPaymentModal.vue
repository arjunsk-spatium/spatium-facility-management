<template>
  <a-modal :open="open" title="Record payment" ok-text="Record payment" :confirm-loading="saving"
    :cancel-button-props="{ disabled: saving }" :mask-closable="false" :closable="!saving" :keyboard="!saving"
    @ok="save" @cancel="emit('update:open', false)">
    <InvoiceErrorAlert :error="apiError" class="mb-4!" />
    <p>Balance due: <strong><MoneyText :value="balance" /></strong></p>
    <a-form layout="vertical">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
        <a-form-item label="Payment date" required v-bind="fieldProps('payment_date')">
          <a-date-picker v-model:value="form.payment_date" value-format="YYYY-MM-DD" format="DD-MM-YYYY" class="w-full"
            :disabled-date="(d: any) => d.format('YYYY-MM-DD') > today()" />
        </a-form-item>
        <a-form-item label="Method" required v-bind="fieldProps('method')">
          <a-select v-model:value="form.method" :options="METHODS" />
        </a-form-item>
        <a-form-item label="Amount received" required v-bind="fieldProps('amount')">
          <a-input v-model:value="form.amount" inputmode="decimal" prefix="₹" data-testid="payment-amount" />
        </a-form-item>
        <a-form-item label="TDS deducted" v-bind="fieldProps('tds_amount')">
          <a-input v-model:value="form.tds_amount" inputmode="decimal" prefix="₹" placeholder="0.00" data-testid="payment-tds" />
        </a-form-item>
      </div>
      <a-form-item label="UTR / cheque / transaction number" :required="needsReference" v-bind="fieldProps('reference_number')">
        <a-input v-model:value="form.reference_number" :maxlength="100" data-testid="payment-reference" />
      </a-form-item>
      <a-form-item label="Proof (optional)" v-bind="fieldProps('attachment')" extra="PDF, JPG or PNG, up to 10 MB">
        <a-upload :before-upload="pick" :file-list="[]" accept=".pdf,.jpg,.jpeg,.png"><a-button>Choose file</a-button></a-upload>
        <span v-if="form.attachment" class="dark:text-gray-200">
          {{ form.attachment.name }} <a-button type="link" size="small" @click="form.attachment = null">Remove</a-button>
        </span>
      </a-form-item>
      <a-form-item label="Notes" v-bind="fieldProps('notes')">
        <a-textarea v-model:value="form.notes" :rows="2" :maxlength="1000" />
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError, isStaleInvoice, type InvoiceApiError } from '../../composables/useInvoiceErrors'
import { formatMoney, toPaise } from '../../composables/useMoney'
import { proofError } from '../../composables/usePaymentProof'
import type { InvoicePayments, PaymentMethod } from '../../composables/invoiceTypes'

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'bank_transfer', label: 'Bank transfer (NEFT / RTGS / IMPS)' }, { value: 'upi', label: 'UPI' },
  { value: 'cheque', label: 'Cheque' }, { value: 'card', label: 'Card' }, { value: 'cash', label: 'Cash' },
  { value: 'other', label: 'Other' },
]

const props = defineProps<{ open: boolean; invoiceId: string; balance: string }>()
const emit = defineEmits<{ 'update:open': [open: boolean]; recorded: [data: InvoicePayments]; stale: [error: InvoiceApiError] }>()

const service = useInvoiceService()
// The backend compares with the Indian business date
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const empty = () => ({
  payment_date: today(), method: 'bank_transfer' as PaymentMethod, amount: '', tds_amount: '', reference_number: '', notes: '',
  attachment: null as File | null,
})
const form = reactive(empty())
const errors = ref<Record<string, string>>({})
const apiError = ref<InvoiceApiError | null>(null)
const saving = ref(false)
const fieldProps = (key: string) => (errors.value[key] ? { validateStatus: 'error' as const, help: errors.value[key] } : {})

watch(() => props.open, (open) => {
  if (!open) return
  Object.assign(form, empty())
  errors.value = {}
  apiError.value = null
}, { immediate: true })

const needsReference = computed(() => form.method !== 'cash' && (toPaise(form.amount) ?? 1n) > 0n)

const pick = (file: File) => {
  const problem = proofError(file)
  errors.value = { ...errors.value, attachment: problem }
  if (!problem) form.attachment = file
  return false // sent with the form
}

const validate = () => {
  const e: Record<string, string> = {}
  const amount = toPaise(form.amount)
  const tds = form.tds_amount.trim() ? toPaise(form.tds_amount) : 0n
  if (!form.payment_date) e.payment_date = 'Choose the payment date'
  if (amount === null) e.amount = 'Enter an amount with up to 2 decimals'
  if (tds === null) e.tds_amount = 'Enter an amount with up to 2 decimals'
  if (amount !== null && tds !== null) {
    if (amount + tds === 0n) e.amount = 'Enter an amount received, TDS, or both'
    else if (amount + tds > (toPaise(props.balance) ?? 0n)) e.amount = `Amount and TDS cannot exceed ${formatMoney(props.balance)}`
  }
  if (needsReference.value && !form.reference_number.trim()) e.reference_number = 'Enter the reference number'
  errors.value = e
  return !Object.keys(e).length
}

const FIELD_OF: Record<string, string> = {
  INVALID_PAYMENT_AMOUNT: 'amount', PAYMENT_EXCEEDS_BALANCE: 'amount', INVALID_PAYMENT_DATE: 'payment_date',
  PAYMENT_REFERENCE_REQUIRED: 'reference_number', DUPLICATE_PAYMENT_REFERENCE: 'reference_number',
}
const save = async () => {
  if (saving.value || !validate()) return
  saving.value = true
  apiError.value = null
  try {
    const data = await service.recordPayment(props.invoiceId, {
      payment_date: form.payment_date, method: form.method, amount: form.amount.trim(),
      tds_amount: form.tds_amount.trim() || undefined, reference_number: form.reference_number.trim(),
      notes: form.notes.trim(), attachment: form.attachment,
    })
    emit('update:open', false)
    emit('recorded', data)
  } catch (err) {
    const e = toInvoiceError(err)
    if (isStaleInvoice(e)) {
      emit('update:open', false)
      emit('stale', e)
    } else if (FIELD_OF[e.code]) errors.value = { [FIELD_OF[e.code]!]: e.message }
    else {
      errors.value = Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v.join(' ')]))
      apiError.value = e
    }
  } finally {
    saving.value = false
  }
}
</script>

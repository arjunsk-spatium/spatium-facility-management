<template>
  <a-card data-testid="payments-card">
    <template #title><DollarOutlined /> Payment Details</template>
    <template #extra>
      <a-space>
        <PaymentStatusTag v-if="data && invoice.status === 'submitted'" :status="data.summary.payment_status" :overdue="data.summary.is_overdue" />
        <a-button v-if="allowed('record_payment')" size="small" :disabled="!data" data-testid="record-payment" @click="recordOpen = true">
          <PlusCircleOutlined /> Record Payment
        </a-button>
      </a-space>
    </template>

    <a-alert v-if="error" type="error" show-icon :message="error" class="mb-3!">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>
    <a-spin :spinning="loading">
      <template v-if="data">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4" data-testid="payment-summary">
          <div v-for="s in totals" :key="s.label">
            <div class="text-gray-500 dark:text-gray-400">{{ s.label }}</div>
            <MoneyText :value="s.value" class="font-semibold dark:text-gray-100" />
          </div>
        </div>
        <p v-if="!data.payments.length" class="text-center text-gray-500 dark:text-gray-400 p-6 mb-0">
          No payments have been recorded for this invoice yet.
        </p>
        <a-table v-else :columns="columns" :data-source="data.payments" row-key="id" size="small" :pagination="false"
          :scroll="{ x: 'max-content' }">
          <template #bodyCell="{ column, record }">
            <span v-if="column.key === 'date'" :class="struck(record)">{{ formatDisplayDate(record.payment_date) }}</span>
            <span v-else-if="column.key === 'method'" :class="struck(record)">{{ record.method_label }}</span>
            <span v-else-if="column.key === 'reference'" :class="struck(record)">{{ record.reference_number || '-' }}</span>
            <MoneyText v-else-if="column.key === 'amount'" :value="record.amount" :class="struck(record)" />
            <MoneyText v-else-if="column.key === 'tds'" :value="record.tds_amount" :class="struck(record)" />
            <template v-else-if="column.key === 'by'">
              {{ record.recorded_by?.name || '-' }}
              <div v-if="record.status === 'reversed'" class="text-red-500" data-testid="reversed">
                Reversed {{ formatDisplayDateTime(record.reversed_at) }} by {{ record.reversed_by?.name || '-' }}: {{ record.reversal_reason }}
              </div>
            </template>
            <template v-else-if="column.key === 'proof'">
              <a-button v-if="record.has_attachment" type="link" size="small" class="px-0" :loading="busy === record.id"
                @click="download(record as InvoicePayment)">{{ record.attachment_name || 'Download' }}</a-button>
              <a-upload v-else-if="canAttach && record.status === 'recorded'" :show-upload-list="false" accept=".pdf,.jpg,.jpeg,.png"
                :before-upload="(f: File) => attach(record.id, f)">
                <a-button type="link" size="small" class="px-0" :loading="busy === record.id">Add file</a-button>
              </a-upload>
              <template v-else>-</template>
            </template>
            <a-button v-else-if="column.key === 'actions' && record.status === 'recorded'" type="link" danger size="small"
              data-testid="reverse" @click="startReverse(record as InvoicePayment)">Reverse</a-button>
          </template>
        </a-table>
      </template>
    </a-spin>

    <RecordPaymentModal v-if="data" v-model:open="recordOpen" :invoice-id="invoice.id!" :balance="data.summary.balance_due"
      @recorded="onRecorded" @stale="e => emit('stale', e)" />
    <a-modal :open="!!reversing" title="Reverse payment" ok-text="Reverse" :ok-button-props="{ danger: true }" :confirm-loading="saving"
      :cancel-button-props="{ disabled: saving }" :mask-closable="false" :closable="!saving" :keyboard="!saving"
      @ok="reverse" @cancel="reversing = null">
      <p>The payment stays in the list as reversed and its amount becomes due again.</p>
      <a-form layout="vertical">
        <a-form-item label="Reason" required :validate-status="reasonError ? 'error' : undefined" :help="reasonError || undefined">
          <a-textarea v-model:value="reason" :rows="3" :maxlength="1000" data-testid="reverse-reason" @change="reasonError = ''" />
        </a-form-item>
      </a-form>
    </a-modal>
  </a-card>
</template>

<script setup lang="ts">
import { DollarOutlined, PlusCircleOutlined } from '@ant-design/icons-vue'
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError, isStaleInvoice, type InvoiceApiError } from '../../composables/useInvoiceErrors'
import { useInvoicePermissions } from '../../composables/useInvoicePermissions'
import { proofError } from '../../composables/usePaymentProof'
import { saveBlob } from '../../composables/usePdfDownload'
import type { InvoiceButton, InvoiceDetail, InvoicePayment, InvoicePayments } from '../../composables/invoiceTypes'

const MIN_REASON = 5 // mirrors the backend

const props = defineProps<{ invoice: InvoiceDetail }>()
/** changed: the invoice's balance, buttons and history need a reload. */
const emit = defineEmits<{ changed: []; stale: [error: InvoiceApiError] }>()

const service = useInvoiceService()
const { can } = useInvoicePermissions()
const { formatDisplayDate, formatDisplayDateTime } = useDate()

const allowed = (a: InvoiceButton) => props.invoice.available_actions.includes(a)
// A file can be added after the invoice is paid, when record_payment is no longer offered
const canAttach = computed(() => props.invoice.status === 'submitted' && can('invoice', 'record_payment'))

const data = ref<InvoicePayments | null>(null)
const loading = ref(false)
const error = ref('')
const recordOpen = ref(false)
const busy = ref('')

const totals = computed(() => {
  const s = data.value!.summary
  return [
    { label: 'Invoice total', value: s.grand_total }, { label: 'Received', value: s.amount_paid },
    { label: 'TDS', value: s.tds_total }, { label: 'Balance due', value: s.balance_due },
  ]
})
const columns = computed(() => [
  { title: 'Date', key: 'date' }, { title: 'Method', key: 'method' }, { title: 'Reference', key: 'reference' },
  { title: 'Amount', key: 'amount', align: 'right' as const }, { title: 'TDS', key: 'tds', align: 'right' as const },
  { title: 'Recorded by', key: 'by' }, { title: 'Proof', key: 'proof' },
  ...(allowed('reverse_payment') ? [{ title: 'Actions', key: 'actions' }] : []),
])
const struck = (p: any) => (p.status === 'reversed' ? 'line-through text-gray-400' : '')

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    data.value = await service.getPayments(props.invoice.id!)
  } catch (err) {
    error.value = toInvoiceError(err).message
  } finally {
    loading.value = false
  }
}
const apply = (d: InvoicePayments, text: string) => {
  data.value = d
  message.success(text)
  emit('changed')
}
const onRecorded = (d: InvoicePayments) => apply(d, 'Payment recorded')

const reversing = ref<InvoicePayment | null>(null)
const reason = ref('')
const reasonError = ref('')
const saving = ref(false)
const startReverse = (p: InvoicePayment) => {
  reversing.value = p
  reason.value = ''
  reasonError.value = ''
}
const reverse = async () => {
  if (saving.value || !reversing.value) return
  const text = reason.value.trim()
  if (text.length < MIN_REASON) {
    reasonError.value = `Enter a reason of at least ${MIN_REASON} characters`
    return
  }
  saving.value = true
  try {
    const d = await service.reversePayment(props.invoice.id!, reversing.value.id, text)
    reversing.value = null
    apply(d, 'Payment reversed')
  } catch (err) {
    const e = toInvoiceError(err)
    if (isStaleInvoice(e)) {
      reversing.value = null
      emit('stale', e)
    } else if (e.code === 'PAYMENT_ALREADY_REVERSED') {
      reversing.value = null
      message.error(e.message)
      await load()
      emit('changed')
    } else reasonError.value = e.message
  } finally {
    saving.value = false
  }
}

const attach = (paymentId: string, file: File) => {
  const problem = proofError(file)
  if (problem) message.error(problem)
  else void withBusy(paymentId, async () => apply(await service.addPaymentProof(props.invoice.id!, paymentId, file), 'File added'))
  return false // we upload it ourselves
}
const download = (p: InvoicePayment) => withBusy(p.id, async () =>
  saveBlob(await service.getPaymentProof(props.invoice.id!, p.id), p.attachment_name || 'payment-proof'))
const withBusy = async (id: string, run: () => Promise<void>) => {
  if (busy.value) return
  busy.value = id
  try {
    await run()
  } catch (err) {
    message.error(toInvoiceError(err).message)
  } finally {
    busy.value = ''
  }
}

onMounted(load)
</script>

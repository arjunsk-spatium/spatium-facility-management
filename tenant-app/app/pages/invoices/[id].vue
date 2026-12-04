<template>
  <div class="flex flex-col gap-6">
    <a-alert v-if="loadError" type="error" show-icon :message="loadError">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
      <template #description><NuxtLink to="/invoices">Back to invoices</NuxtLink></template>
    </a-alert>
    <div v-else-if="!invoice" class="flex justify-center p-12"><a-spin size="large" /></div>

    <template v-else>
      <div class="flex flex-wrap justify-between gap-4">
        <div>
          <NuxtLink to="/invoices">← Invoices</NuxtLink>
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-0">{{ invoice.display_number }}</h1>
            <InvoiceStatusTag :status="invoice.status" />
            <InvoiceReviewTag v-if="invoice.status === 'draft'" :status="invoice.review_status" />
            <PaymentStatusTag v-if="invoice.status === 'submitted'" :status="invoice.payment_status" :overdue="invoice.is_overdue" />
            <InvoiceSourceTag :source="invoice.source_type" :auto="invoice.is_system_generated" />
          </div>
          <p class="text-gray-500 dark:text-gray-400 mb-0">{{ summary }}</p>
          <p v-if="invoice.recurring_template" class="text-gray-500 dark:text-gray-400 mb-0">
            Generated from <NuxtLink :to="`/invoices/recurring/${invoice.recurring_template}`">a recurring template</NuxtLink><template v-if="invoice.recurring_sequence_index != null">
              (run #{{ invoice.recurring_sequence_index + 1 }})</template>
          </p>
        </div>
        <a-space v-if="invoice.status === 'draft'" wrap data-testid="draft-actions">
          <a-button v-if="allowed('edit')" :disabled="busy" data-testid="edit" @click="startEdit">Edit</a-button>
          <a-popconfirm v-if="allowed('regenerate')" title="Recalculate lines from the current termsheet and tax settings?"
            ok-text="Regenerate" @confirm="regenerate">
            <a-button :loading="regenerating" data-testid="regenerate">Regenerate</a-button>
          </a-popconfirm>
          <a-button :loading="pdfBusy === 'view'" data-testid="preview-pdf" @click="viewPdf(true)">Preview PDF</a-button>
          <a-popconfirm v-if="allowed('delete')" title="Delete this draft?" ok-text="Delete" @confirm="remove">
            <a-button danger :disabled="busy" data-testid="delete">Delete</a-button>
          </a-popconfirm>
          <a-button v-if="allowed('submit')" type="primary" :disabled="busy" data-testid="submit" @click="startSubmit">Submit</a-button>
        </a-space>
        <a-space v-else wrap data-testid="final-actions">
          <a-button :loading="pdfBusy === 'view'" :disabled="!!pdfBusy" data-testid="view-pdf" @click="viewPdf()">View PDF</a-button>
          <a-button :loading="pdfBusy === 'download'" :disabled="!!pdfBusy" data-testid="download-pdf"
            @click="download">Download PDF</a-button>
          <a-button v-if="allowed('cancel')" danger data-testid="cancel" @click="startCancel">Cancel invoice</a-button>
        </a-space>
      </div>

      <InvoiceErrorAlert :error="apiError" :rent="isRent" :company-id="invoice.company" :facility-id="invoice.facility" />

      <a-alert v-if="invoice.status === 'cancelled'" type="error" show-icon data-testid="cancelled-banner"
        :message="`Cancelled on ${formatDisplayDateTime(invoice.cancelled_at)} · Reason: ${invoice.cancellation_reason}`" />
      <a-alert v-else-if="pdfPending" type="info" show-icon data-testid="pdf-pending"
        message="The PDF is being generated. Download still works." />

      <div class="grid grid-cols-1 gap-6" :class="invoice.status === 'draft' && 'xl:grid-cols-4'">
        <div class="flex flex-col gap-6 min-w-0" :class="invoice.status === 'draft' && 'xl:col-span-3'">
          <InvoicePartiesCard :invoice="invoice" />
          <a-card>
            <InvoiceLinesTable :lines="invoice.lines" :is-intra-state="invoice.is_intra_state" class="mb-6!" />
            <InvoiceTotals :invoice="invoice" />
          </a-card>
          <a-card v-if="invoice.notes" title="Notes"><p class="whitespace-pre-line mb-0">{{ invoice.notes }}</p></a-card>
        </div>
        <div v-if="invoice.status === 'draft'">
          <InvoiceReviewCard :invoice="invoice" @updated="onReviewed" @stale="onStale" />
        </div>
      </div>

      <InvoicePaymentsCard v-if="invoice.status !== 'draft'" :key="paymentsKey" :invoice="invoice" @changed="refresh" @stale="onStale" />
      <InvoiceHistoryCard :invoice-id="id" :revision="revision" />

      <template v-if="invoice.status === 'draft'">
        <RentDraftEditModal v-if="isRent" v-model:open="editOpen" :invoice="invoice" @saved="onSaved" @stale="onStale" />
        <a-drawer v-else v-model:open="editOpen" title="Edit draft" width="min(1000px, 100vw)" :mask-closable="false"
          destroy-on-close>
          <GeneralInvoiceForm v-if="editOpen" :invoice="invoice" @saved="onSaved" @stale="onStale"
            @cancel="editOpen = false" />
        </a-drawer>
        <a-modal v-model:open="submitOpen" :title="`Submit ${invoice.display_number}?`" ok-text="Submit"
          :confirm-loading="submitting" :cancel-button-props="{ disabled: submitting }" :mask-closable="false"
          :closable="!submitting" :keyboard="!submitting" @ok="submit">
          <p>A permanent number will be assigned and the invoice can no longer be edited.</p>
          <p class="mb-0">{{ invoice.company_name }} · <MoneyText :value="invoice.grand_total" /></p>
        </a-modal>
      </template>
      <CancelInvoiceModal v-if="invoice.status === 'submitted'" v-model:open="cancelOpen" :invoice="invoice"
        @cancelled="onCancelled" @stale="onStale" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../../composables/invoiceService'
import { toInvoiceError, isStaleInvoice, type InvoiceApiError } from '../../../composables/useInvoiceErrors'
import { formatMoney } from '../../../composables/useMoney'
import { usePdfDownload } from '../../../composables/usePdfDownload'
import type { InvoiceButton, InvoiceDetail } from '../../../composables/invoiceTypes'

// Emails link here, so it must load with only an id
definePageMeta({ middleware: 'auth' })

const service = useInvoiceService()
const { openPdf, downloadPdf } = usePdfDownload()
const { formatDisplayDate, formatDisplayDateTime } = useDate()
const id = useRoute().params.id as string

const invoice = ref<InvoiceDetail | null>(null)
const loadError = ref('')
const apiError = ref<InvoiceApiError | null>(null)
const editOpen = ref(false)
const regenerating = ref(false)
const pdfBusy = ref<'view' | 'download' | null>(null)
const deleting = ref(false)
const submitOpen = ref(false)
const submitting = ref(false)
const cancelOpen = ref(false)
const busy = computed(() => regenerating.value || deleting.value || submitting.value)
const pdfPending = computed(() => invoice.value?.status === 'submitted' && !invoice.value.pdf_generated_at)
// The backend decides from permission, status and who prepared the invoice
const allowed = (action: InvoiceButton) => !!invoice.value?.available_actions.includes(action)
// Any change to the invoice reloads the history
const revision = ref(0)
watch(invoice, (_now, before) => { if (before) revision.value++ })
const paymentsKey = ref(0)
const isRent = computed(() => invoice.value?.source_type === 'rent')

const summary = computed(() => {
  const i = invoice.value!
  return [
    i.company_name, i.facility_name, `Invoice date ${formatDisplayDate(i.invoice_date)}`,
    i.due_date && `Due ${formatDisplayDate(i.due_date)}`,
    i.period_from && `Period ${formatDisplayDate(i.period_from)} – ${formatDisplayDate(i.period_to)}`,
  ].filter(Boolean).join(' · ')
})

const load = async () => {
  loadError.value = ''
  try {
    invoice.value = await service.getInvoice(id)
  } catch (err) {
    const e = toInvoiceError(err)
    loadError.value = e.status === 404 ? 'This invoice was not found. It may have been deleted.' : e.message
  }
}

const fail = async (err: unknown) => {
  const e = toInvoiceError(err)
  if (isStaleInvoice(e)) await onStale(e)
  else apiError.value = e
}
const onStale = async (e: InvoiceApiError) => {
  message.error(e.message)
  editOpen.value = false
  submitOpen.value = false
  cancelOpen.value = false
  apiError.value = null
  await load()
  paymentsKey.value++
}
/** Payments changed: refresh balance and buttons, but keep the page if this fails. */
const refresh = async () => {
  try {
    invoice.value = await service.getInvoice(id)
  } catch (err) {
    message.error(toInvoiceError(err).message)
  }
}
const onReviewed = (updated: InvoiceDetail) => {
  apiError.value = null
  invoice.value = updated
}

const startEdit = () => {
  apiError.value = null
  editOpen.value = true
}
const onSaved = (updated: InvoiceDetail) => {
  invoice.value = updated
  editOpen.value = false
  message.success('Draft saved')
}

const regenerate = async () => {
  if (busy.value) return
  regenerating.value = true
  apiError.value = null
  try {
    invoice.value = await service.regenerateRentDraft(id)
    message.success('Draft recalculated')
  } catch (err) {
    await fail(err)
  } finally {
    regenerating.value = false
  }
}

const startSubmit = () => {
  apiError.value = null
  submitOpen.value = true
}
const submit = async () => {
  if (busy.value) return
  submitting.value = true
  try {
    const before = invoice.value!.grand_total
    const res = await service.submitInvoice(id)
    invoice.value = res
    message.success(`Invoice ${res.display_number} submitted`)
    // Submitting recalculates with the current tax settings
    if (res.grand_total !== before) {
      message.warning(`The total was recalculated: ${formatMoney(before)} → ${formatMoney(res.grand_total)}`, 8)
    }
  } catch (err) {
    await fail(err)
  } finally {
    submitting.value = false
    submitOpen.value = false
  }
}

const startCancel = () => {
  apiError.value = null
  cancelOpen.value = true
}
const onCancelled = (updated: InvoiceDetail) => {
  invoice.value = updated
  paymentsKey.value++
  message.success(`Invoice ${updated.display_number} cancelled`)
}

const withPdf = async (kind: 'view' | 'download', run: () => Promise<void>) => {
  if (pdfBusy.value) return
  pdfBusy.value = kind
  apiError.value = null
  try {
    await run()
  } catch (err) {
    await fail(err)
  } finally {
    pdfBusy.value = null
  }
}
const viewPdf = (preview = false) => withPdf('view', () => openPdf(id, preview))
const download = () => withPdf('download', async () => {
  await downloadPdf(id, invoice.value!.display_number!)
  revision.value++
})

// The PDF is made in the background after submit: check every 5 s, at most 6 times
let timer: ReturnType<typeof setTimeout> | undefined
const pollPdf = (left = 6) => {
  if (!left) return
  timer = setTimeout(async () => {
    const before = invoice.value
    const fresh = await service.getInvoice(id).catch(() => null)
    if (!pdfPending.value) return
    // Skip the result if the page changed while it was loading
    if (fresh && invoice.value === before) invoice.value = fresh
    if (pdfPending.value && mounted) pollPdf(left - 1)
  }, 5000)
}
let mounted = true
watch(pdfPending, (pending) => {
  clearTimeout(timer)
  if (pending && mounted) pollPdf()
})
onBeforeUnmount(() => {
  mounted = false
  clearTimeout(timer)
})

const remove = async () => {
  if (busy.value) return
  deleting.value = true
  apiError.value = null
  try {
    await service.deleteDraft(id)
    message.success('Draft deleted')
    await navigateTo('/invoices')
  } catch (err) {
    await fail(err)
  } finally {
    deleting.value = false
  }
}

onMounted(load)
</script>

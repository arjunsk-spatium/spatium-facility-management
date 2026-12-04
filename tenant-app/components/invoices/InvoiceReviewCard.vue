<template>
  <a-card data-testid="review-card">
    <template #title><SafetyCertificateOutlined class="text-blue-500" /> Approval Workflow</template>

    <div class="flex items-center justify-between mb-3">
      <span class="text-gray-500 dark:text-gray-400">Status</span>
      <InvoiceReviewTag v-if="review.status !== 'none'" :status="review.status" />
      <a-tag v-else>Draft</a-tag>
    </div>
    <dl class="mb-3 text-sm dark:text-gray-200">
      <div v-for="r in rows" :key="r.label" class="flex justify-between gap-3">
        <dt class="text-gray-500 dark:text-gray-400">{{ r.label }}</dt><dd class="mb-1 text-right">{{ r.value }}</dd>
      </div>
    </dl>
    <a-alert v-if="review.comment" class="mb-3!" show-icon :type="review.status === 'changes_requested' ? 'warning' : 'info'"
      :message="review.status === 'changes_requested' ? 'Changes requested' : 'Reviewer comment'" data-testid="review-comment">
      <template #description><span class="whitespace-pre-line">{{ review.comment }}</span></template>
    </a-alert>
    <p v-if="hint" class="text-gray-500 dark:text-gray-400">{{ hint }}</p>
    <InvoiceErrorAlert :error="apiError" class="mb-3!" />

    <div class="flex flex-col gap-2">
      <a-button v-if="allowed('request_review')" type="primary" block data-testid="request-review" @click="start('request_review')">
        <SendOutlined /> {{ review.status === 'changes_requested' ? 'Submit for Review again' : 'Submit for Review' }}
      </a-button>
      <a-button v-if="allowed('approve')" type="primary" block data-testid="approve" class="bg-green-600!" @click="start('approve')">
        <CheckCircleOutlined /> Approve Invoice
      </a-button>
      <a-button v-if="allowed('request_changes')" block data-testid="request-changes" @click="start('request_changes')">
        <EditOutlined /> Request Changes
      </a-button>
      <a-button v-if="allowed('assign_reviewer')" block data-testid="assign-reviewer" @click="start('assign_reviewer')">
        <UserOutlined /> {{ review.reviewer ? 'Change Reviewer' : 'Assign Reviewer' }}
      </a-button>
      <a-popconfirm v-if="allowed('withdraw_review')" title="Withdraw and unlock the draft? It must be reviewed again."
        ok-text="Withdraw" @confirm="withdraw">
        <a-button block :loading="saving && !mode" data-testid="withdraw-review">Withdraw</a-button>
      </a-popconfirm>
    </div>

    <a-modal :open="!!mode" :title="mode ? TITLES[mode] : ''" :ok-text="mode ? OK[mode] : ''" :confirm-loading="saving"
      :cancel-button-props="{ disabled: saving }" :mask-closable="false" :closable="!saving" :keyboard="!saving"
      @ok="save" @cancel="mode = null">
      <InvoiceErrorAlert :error="modalError" class="mb-4!" />
      <a-form layout="vertical">
        <a-form-item v-if="picksReviewer" label="Reviewer"
          :extra="!loadingReviewers && !reviewers.length ? 'No eligible reviewers. A reviewer needs Approve permission and must not have prepared this invoice.'
            : 'Leave empty to let anyone with Approve permission review it.'">
          <a-select v-model:value="reviewerId" :options="reviewerOptions" :loading="loadingReviewers" allow-clear
            show-search option-filter-prop="label" placeholder="Anyone who can approve" data-testid="reviewer-select" />
        </a-form-item>
        <a-form-item v-if="mode !== 'assign_reviewer'" :label="mode === 'request_changes' ? 'What needs to change?' : 'Comment (optional)'"
          :required="mode === 'request_changes'" :validate-status="commentError ? 'error' : undefined" :help="commentError || undefined">
          <a-textarea v-model:value="comment" :rows="3" :maxlength="1000" data-testid="review-comment-input" @change="commentError = ''" />
        </a-form-item>
        <p v-if="mode === 'approve'" class="mb-0">Approving does not issue the invoice. It still has to be submitted.</p>
      </a-form>
    </a-modal>
  </a-card>
</template>

<script setup lang="ts">
import { CheckCircleOutlined, EditOutlined, SafetyCertificateOutlined, SendOutlined, UserOutlined } from '@ant-design/icons-vue'
import { useInvoiceService } from '../../composables/invoiceService'
import { toInvoiceError, isStaleInvoice, type InvoiceApiError } from '../../composables/useInvoiceErrors'
import type { InvoiceButton, InvoiceDetail, PersonRef } from '../../composables/invoiceTypes'

type Mode = 'request_review' | 'assign_reviewer' | 'approve' | 'request_changes'
const TITLES: Record<Mode, string> = {
  request_review: 'Submit for review', assign_reviewer: 'Assign reviewer', approve: 'Approve invoice', request_changes: 'Request changes',
}
const OK: Record<Mode, string> = { request_review: 'Submit for Review', assign_reviewer: 'Save', approve: 'Approve', request_changes: 'Send back' }
const MIN_COMMENT = 5 // mirrors the backend

const props = defineProps<{ invoice: InvoiceDetail }>()
const emit = defineEmits<{ updated: [invoice: InvoiceDetail]; stale: [error: InvoiceApiError] }>()

const service = useInvoiceService()
const { formatDisplayDateTime } = useDate()

const review = computed(() => props.invoice.review)
const allowed = (a: InvoiceButton) => props.invoice.available_actions.includes(a)
const nameOf = (p: PersonRef | null) => p?.name || 'Unnamed user'

const rows = computed(() => {
  const r = review.value
  const out: { label: string; value: string }[] = []
  if (r.reviewer) out.push({ label: 'Reviewer', value: nameOf(r.reviewer) })
  if (r.status !== 'none' && r.requested_by) {
    out.push({ label: 'Sent by', value: `${nameOf(r.requested_by)}, ${formatDisplayDateTime(r.requested_at)}` })
  }
  if (r.reviewed_by) out.push({ label: 'Reviewed by', value: `${nameOf(r.reviewed_by)}, ${formatDisplayDateTime(r.reviewed_at)}` })
  return out
})
const hint = computed(() => {
  const r = review.value
  if (r.status === 'pending') return 'The draft is locked while it is in review.'
  if (r.status === 'approved') return 'Approved. Submit it to assign the invoice number.'
  if (r.status === 'none' && r.approval_required) return 'This invoice must be approved before it can be submitted.'
  return ''
})

const mode = ref<Mode | null>(null)
const saving = ref(false)
const comment = ref('')
const commentError = ref('')
const apiError = ref<InvoiceApiError | null>(null)
const modalError = ref<InvoiceApiError | null>(null)
const reviewers = ref<PersonRef[]>([])
const reviewerId = ref<string | undefined>()
const loadingReviewers = ref(false)
const picksReviewer = computed(() => mode.value === 'request_review' || mode.value === 'assign_reviewer')
const reviewerOptions = computed(() => reviewers.value.map(p => ({ value: p.id!, label: nameOf(p) })))

const start = async (m: Mode) => {
  mode.value = m
  comment.value = ''
  commentError.value = ''
  apiError.value = null
  modalError.value = null
  reviewerId.value = undefined
  if (!picksReviewer.value) return
  loadingReviewers.value = true
  reviewers.value = []
  try {
    reviewers.value = await service.listReviewers(props.invoice.id!)
    const current = review.value.reviewer?.id
    if (current && reviewers.value.some(p => p.id === current)) reviewerId.value = current
  } catch (err) {
    modalError.value = toInvoiceError(err)
  } finally {
    loadingReviewers.value = false
  }
}

const run = async (call: () => Promise<InvoiceDetail>, done: string, showIn: typeof apiError) => {
  if (saving.value) return
  saving.value = true
  showIn.value = null
  try {
    const updated = await call()
    mode.value = null
    message.success(done)
    emit('updated', updated)
  } catch (err) {
    const e = toInvoiceError(err)
    if (isStaleInvoice(e)) {
      mode.value = null
      emit('stale', e)
    } else if (e.code === 'REVIEW_COMMENT_REQUIRED') commentError.value = e.message
    else showIn.value = e
  } finally {
    saving.value = false
  }
}

const save = () => {
  const id = props.invoice.id!
  const text = comment.value.trim()
  switch (mode.value) {
    case 'request_review':
      return run(() => service.requestReview(id, { reviewer_id: reviewerId.value ?? null, comment: text }), 'Sent for review', modalError)
    case 'assign_reviewer':
      return run(() => service.assignReviewer(id, reviewerId.value ?? null), 'Reviewer updated', modalError)
    case 'approve':
      return run(() => service.approveInvoice(id, text), 'Invoice approved', modalError)
    case 'request_changes':
      if (text.length < MIN_COMMENT) {
        commentError.value = `Enter a comment of at least ${MIN_COMMENT} characters`
        return
      }
      return run(() => service.requestChanges(id, text), 'Sent back for changes', modalError)
  }
}
const withdraw = () => run(() => service.withdrawReview(props.invoice.id!), 'Review withdrawn', apiError)
</script>

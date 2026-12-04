<template>
  <div>
    <a-alert v-if="error" type="error" show-icon :message="error" class="mb-3!" />
    <div v-if="canUpload" class="mb-3">
      <a-button type="primary" data-testid="upload-document" @click="modalOpen = true"><UploadOutlined /> Upload document</a-button>
    </div>
    <DocumentUploadModal v-model:open="modalOpen" :types="types"
      :upload="(t, f) => uploadTermsheetDocument(companyId, termsheetId, t, f)"
      :error-text="err => toInvoiceError(err).message" @uploaded="load" />
    <a-table :columns="columns" :data-source="documents" row-key="id" size="small" :loading="loading"
      :pagination="false" :scroll="{ x: 'max-content' }" :locale="{ emptyText: 'No documents yet' }">
      <template #bodyCell="{ column, record }">
        <a v-if="column.key === 'name'" :href="record.file" target="_blank" rel="noopener">{{ record.original_filename }}</a>
        <template v-else-if="column.key === 'size'">{{ fileSizeLabel(record.file_size) }}</template>
        <template v-else-if="column.key === 'created_at'">{{ formatDisplayDate(record.created_at) }}</template>
      </template>
    </a-table>
  </div>
</template>

<script setup lang="ts">
import { UploadOutlined } from '@ant-design/icons-vue'
import DocumentUploadModal, { fileSizeLabel } from '../../DocumentUploadModal.vue'
import { asList, useInvoiceService } from '../../../composables/invoiceService'
import { toInvoiceError } from '../../../composables/useInvoiceErrors'
import type { AgreementDocumentType, TermsheetDocument } from '../../../composables/invoiceTypes'

const props = defineProps<{ termsheetId: string; companyId: string; canUpload?: boolean }>()
const { listTermsheetDocuments, uploadTermsheetDocument } = useInvoiceService()
const { formatDisplayDate } = useDate()

// Company KYC document types must never be linked to a termsheet
const types: { value: AgreementDocumentType; label: string }[] = [
  { value: 'lease_deed', label: 'Lease Deed' },
  { value: 'loi', label: 'LOI' },
  { value: 'term_sheet', label: 'Term Sheet' },
  { value: 'service_agreement', label: 'Service Agreement' },
]
const columns = [
  { title: 'Type', dataIndex: 'document_type_display', key: 'type' },
  { title: 'File', key: 'name' },
  { title: 'Size', key: 'size' },
  { title: 'Uploaded', key: 'created_at' },
]
const documents = ref<TermsheetDocument[]>([])
const loading = ref(false)
const error = ref('')
const modalOpen = ref(false)

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    documents.value = asList(await listTermsheetDocuments(props.termsheetId))
  } catch (err) {
    error.value = toInvoiceError(err).message
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

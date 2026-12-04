<template>
  <a-card data-testid="company-documents-card">
    <template #title>
      <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">Documents</span>
    </template>
    <p class="text-sm text-gray-500 dark:text-gray-400">
      KYC documents of the company. Lease deeds, LOIs, term sheets and service agreements are uploaded on the termsheet.
    </p>
    <a-alert v-if="error" type="error" show-icon :message="error" class="mb-3!">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>
    <div v-if="canUpload" class="mb-3">
      <a-button type="primary" data-testid="upload-document" @click="modalOpen = true"><UploadOutlined /> Upload document</a-button>
    </div>
    <DocumentUploadModal v-model:open="modalOpen" :types="KYC_DOCUMENT_TYPES"
      :upload="(t, f) => uploadCompanyDocument(companyId, t, f)"
      :error-text="err => reason(err, 'Could not upload the document')" @uploaded="load" />
    <a-table :columns="columns" :data-source="documents" row-key="id" size="small" :loading="loading"
      :pagination="false" :scroll="{ x: 'max-content' }" :locale="{ emptyText: 'No documents yet' }">
      <template #bodyCell="{ column, record }">
        <a v-if="column.key === 'name'" :href="record.file" target="_blank" rel="noopener">{{ record.original_filename || 'File' }}</a>
        <template v-else-if="column.key === 'size'">{{ fileSizeLabel(record.file_size) }}</template>
        <template v-else-if="column.key === 'created_at'">{{ formatDisplayDate(record.created_at) }}</template>
        <a-popconfirm v-else-if="column.key === 'actions'" title="Delete this document?" ok-text="Delete"
          @confirm="remove(record.id)">
          <a-button type="link" danger size="small" class="px-0" :loading="deleting === record.id" data-testid="delete-document">Delete</a-button>
        </a-popconfirm>
      </template>
    </a-table>
  </a-card>
</template>

<script setup lang="ts">
import { UploadOutlined } from '@ant-design/icons-vue'
import DocumentUploadModal, { fileSizeLabel } from '../DocumentUploadModal.vue'
import { KYC_DOCUMENT_TYPES, useCompanyService, type CompanyDocument } from '../../composables/companyService'
import { useAuthStore } from '../../stores/auth'

const props = defineProps<{ companyId: string }>()
const { getCompanyDocuments, uploadCompanyDocument, deleteCompanyDocument } = useCompanyService()
const { formatDisplayDate } = useDate()
const authStore = useAuthStore()

const canUpload = computed(() => authStore.hasPermission('companies-list:update'))
const canDelete = computed(() => authStore.hasPermission('companies-list:delete'))
const columns = computed(() => [
  { title: 'Type', dataIndex: 'document_type_display', key: 'type' },
  { title: 'File', key: 'name' },
  { title: 'Size', key: 'size' },
  { title: 'Uploaded', key: 'created_at' },
  ...(canDelete.value ? [{ title: 'Actions', key: 'actions' }] : []),
])

const documents = ref<CompanyDocument[]>([])
const loading = ref(false)
const deleting = ref('')
const error = ref('')
const modalOpen = ref(false)

/** The backend puts the reason in `message`, or under error.fields for a rejected file. */
const reason = (err: any, fallback: string) => {
  const fields = err?.data?.error?.fields
  const first = fields && (Object.values(fields)[0] as any)?.[0]
  return first?.message || err?.data?.message || fallback
}

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    documents.value = await getCompanyDocuments(props.companyId)
  } catch (err) {
    error.value = reason(err, 'Could not load documents')
  } finally {
    loading.value = false
  }
}

const remove = async (id: string) => {
  deleting.value = id
  try {
    await deleteCompanyDocument(id)
    documents.value = documents.value.filter(d => d.id !== id)
    message.success('Document deleted')
  } catch (err) {
    message.error(reason(err, 'Could not delete the document'))
  } finally {
    deleting.value = ''
  }
}

watch(() => props.companyId, load)
onMounted(load)
</script>

<template>
  <a-modal :open="open" title="Upload document" ok-text="Upload" :confirm-loading="uploading"
    :ok-button-props="{ disabled: !selected, 'data-testid': 'confirm-upload' }" :mask-closable="!uploading"
    :closable="!uploading" destroy-on-close @ok="submit" @cancel="close">
    <a-form layout="vertical" class="mt-4">
      <a-form-item label="Document type" required>
        <a-select v-model:value="type" :options="types" data-testid="document-type" />
      </a-form-item>
      <a-form-item label="File" required :validate-status="fileError ? 'error' : ''" :help="fileError || undefined">
        <a-upload-dragger v-if="!selected" :before-upload="pick" :show-upload-list="false" :multiple="false"
          :accept="ACCEPT" data-testid="document-dropzone">
          <p class="text-3xl text-blue-500 mb-2"><InboxOutlined /></p>
          <p class="text-sm text-gray-700 dark:text-gray-200">Click or drag a file here</p>
          <p class="text-xs text-gray-500 dark:text-gray-400">PDF, JPG, PNG, DOC or DOCX, up to 10 MB</p>
        </a-upload-dragger>
        <div v-else class="flex items-center gap-3 rounded-md border border-gray-200 dark:border-gray-700 px-3 py-2"
          data-testid="selected-file">
          <FileOutlined class="text-lg text-gray-500" />
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm text-gray-900 dark:text-gray-100">{{ selected.name }}</div>
            <div class="text-xs text-gray-500">{{ fileSizeLabel(selected.size) }}</div>
          </div>
          <a-button type="text" size="small" :disabled="uploading" aria-label="Remove file" data-testid="clear-file"
            @click="selected = null"><DeleteOutlined /></a-button>
        </div>
      </a-form-item>
    </a-form>
  </a-modal>
</template>

<script lang="ts">
export const fileSizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
</script>

<script setup lang="ts" generic="T extends string">
import { DeleteOutlined, FileOutlined, InboxOutlined } from '@ant-design/icons-vue'

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.doc,.docx'
const MAX_BYTES = 10 * 1024 * 1024 // mirrors the backend

const props = defineProps<{
  open: boolean
  types: { value: T; label: string }[]
  /** Sends the file; throw to keep the dialog open and show `errorText(err)`. */
  upload: (type: T, file: File) => Promise<unknown>
  errorText: (err: unknown) => string
}>()
const emit = defineEmits<{ 'update:open': [boolean]; uploaded: [] }>()

const type = ref(props.types[0]!.value) as Ref<T>
const selected = shallowRef<File | null>(null)
const fileError = ref('')
const uploading = ref(false)

watch(() => props.open, (open) => {
  if (!open) return
  type.value = props.types[0]!.value
  selected.value = null
  fileError.value = ''
})

const close = () => {
  if (!uploading.value) emit('update:open', false)
}

/** Keeps the chosen file in the dialog; nothing is sent until Upload is pressed. */
const pick = (file: File) => {
  fileError.value = ''
  if (!/\.(pdf|jpe?g|png|docx?)$/i.test(file.name)) fileError.value = 'Use a PDF, JPG, PNG, DOC or DOCX file'
  else if (file.size > MAX_BYTES) fileError.value = 'The file must be 10 MB or smaller'
  else selected.value = file
  return false
}

const submit = async () => {
  if (!selected.value || uploading.value) return
  uploading.value = true
  fileError.value = ''
  try {
    await props.upload(type.value, selected.value)
    message.success('Document uploaded')
    selected.value = null
    emit('update:open', false)
    emit('uploaded')
  } catch (err) {
    fileError.value = props.errorText(err)
  } finally {
    uploading.value = false
  }
}

defineExpose({ type, selected, fileError, pick, submit })
</script>

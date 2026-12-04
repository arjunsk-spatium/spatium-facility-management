<template>
  <div class="flex flex-col gap-6 max-w-4xl">
    <h1 class="text-2xl font-bold text-gray-900 dark:text-white">New termsheet</h1>
    <TermsheetErrorAlert :error="apiError" />
    <a-card>
      <TermsheetForm :form="form" :errors="errors" />
      <div class="flex justify-end gap-3">
        <NuxtLink to="/invoices/termsheets"><a-button>Cancel</a-button></NuxtLink>
        <a-button type="primary" :loading="saving" data-testid="create" @click="create">Create draft</a-button>
      </div>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { useInvoiceService } from '../../../../composables/invoiceService'
import { toInvoiceError, type InvoiceApiError } from '../../../../composables/useInvoiceErrors'
import { buildTermsheet, termsheetFieldErrors, toTermsheetForm, validateTermsheet } from '../../../../composables/useTermsheetForm'

definePageMeta({ middleware: 'auth' })

const { createTermsheet } = useInvoiceService()
const route = useRoute()
const fromQuery = (key: string) => (typeof route.query[key] === 'string' ? route.query[key] as string : null)

const form = reactive({ ...toTermsheetForm(), company: fromQuery('company'), facility: fromQuery('facility') })
const errors = ref<Record<string, string>>({})
const apiError = ref<InvoiceApiError | null>(null)
const saving = ref(false)

const create = async () => {
  if (saving.value) return
  errors.value = validateTermsheet(form)
  if (Object.keys(errors.value).length) return
  saving.value = true
  apiError.value = null
  try {
    const t = await createTermsheet({ company: form.company!, facility: form.facility!, ...buildTermsheet(form) })
    message.success('Termsheet draft created')
    await navigateTo(`/invoices/termsheets/${t.id}`)
  } catch (err) {
    apiError.value = toInvoiceError(err)
    errors.value = termsheetFieldErrors(apiError.value)
  } finally {
    saving.value = false
  }
}
</script>

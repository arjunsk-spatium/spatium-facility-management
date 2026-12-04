<template>
  <div class="flex flex-col gap-6">
    <div>
      <NuxtLink to="/invoices">← Invoices</NuxtLink>
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">New consumption invoice</h1>
    </div>
    <a-card>
      <GeneralInvoiceForm @saved="onSaved" @cancel="navigateTo('/invoices')" />
    </a-card>
  </div>
</template>

<script setup lang="ts">
import type { InvoiceDetail } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const onSaved = (invoice: InvoiceDetail) => {
  message.success('Draft created')
  return navigateTo(`/invoices/${invoice.id}`)
}
</script>

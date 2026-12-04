<template>
  <div class="flex flex-col gap-6">
    <div>
      <NuxtLink to="/invoices/recurring">← Recurring templates</NuxtLink>
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white">New recurring template</h1>
    </div>
    <a-card>
      <RecurringTemplateForm @saved="onSaved" @cancel="navigateTo('/invoices/recurring')" />
    </a-card>
  </div>
</template>

<script setup lang="ts">
import type { RecurringTemplate } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const onSaved = (template: RecurringTemplate) => {
  message.success('Recurring template created')
  return navigateTo(`/invoices/recurring/${template.id}`)
}
</script>

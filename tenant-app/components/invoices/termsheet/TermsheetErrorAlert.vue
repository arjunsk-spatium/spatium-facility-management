<template>
  <a-alert v-if="error" type="error" show-icon :message="error.message" data-testid="termsheet-error">
    <template v-if="conflicts.length" #description>
      <NuxtLink v-for="(id, i) in conflicts" :key="id" :to="`/invoices/termsheets/${id}`" class="mr-3">
        Conflicting termsheet {{ conflicts.length > 1 ? i + 1 : '' }}
      </NuxtLink>
    </template>
  </a-alert>
</template>

<script setup lang="ts">
import type { InvoiceApiError } from '../../../composables/useInvoiceErrors'

const props = defineProps<{ error: InvoiceApiError | null }>()
const conflicts = computed<string[]>(() => props.error?.details.conflicting_ids ?? [])
</script>

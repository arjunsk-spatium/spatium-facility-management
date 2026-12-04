<template>
  <a-tag :color="tag.color">{{ tag.label }}</a-tag>
</template>

<script setup lang="ts">
import type { InvoiceStatus } from '../../composables/invoiceTypes'

const props = defineProps<{ status: InvoiceStatus }>()

const TAGS: Record<InvoiceStatus, { color: string; label: string }> = {
  draft: { color: 'gold', label: 'Draft' },
  submitted: { color: 'green', label: 'Submitted' },
  cancelled: { color: 'red', label: 'Cancelled' },
}
const tag = computed(() => TAGS[props.status] ?? { color: 'default', label: props.status })
</script>

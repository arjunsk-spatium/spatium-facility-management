<template>
  <span>
    <a-tag :color="tag.color">{{ tag.label }}</a-tag>
    <a-tag v-if="auto">Auto</a-tag>
  </span>
</template>

<script setup lang="ts">
import type { InvoiceSource } from '../../composables/invoiceTypes'

const props = defineProps<{ source: InvoiceSource; auto?: boolean }>()

const TAGS: Record<InvoiceSource, { color: string; label: string }> = {
  rent: { color: 'blue', label: 'Rent' },
  consumption: { color: 'purple', label: 'Consumption' },
  recurring: { color: 'cyan', label: 'Recurring' },
}
const tag = computed(() => TAGS[props.source] ?? { color: 'default', label: props.source })
</script>

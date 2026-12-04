<template>
  <a-tag :color="COLORS[status]" class="capitalize">{{ status }}</a-tag>
</template>

<script setup lang="ts">
import type { TermsheetStatus } from '../../../composables/invoiceTypes'

defineProps<{ status: TermsheetStatus }>()
const COLORS: Record<TermsheetStatus, string> = { draft: 'gold', active: 'green', superseded: 'default', expired: 'red' }
</script>

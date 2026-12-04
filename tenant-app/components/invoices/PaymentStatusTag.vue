<template>
  <span>
    <a-tag :color="tag.color">{{ tag.label }}</a-tag>
    <a-tag v-if="overdue" color="red">Overdue</a-tag>
  </span>
</template>

<script setup lang="ts">
import type { PaymentStatus } from '../../composables/invoiceTypes'

const props = defineProps<{ status: PaymentStatus; overdue?: boolean }>()

const TAGS: Record<PaymentStatus, { color: string; label: string }> = {
  pending: { color: 'default', label: 'Pending' },
  partially_paid: { color: 'gold', label: 'Partially paid' },
  paid: { color: 'green', label: 'Paid' },
}
const tag = computed(() => TAGS[props.status] ?? TAGS.pending)
</script>

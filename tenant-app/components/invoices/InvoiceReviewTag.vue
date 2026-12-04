<template>
  <a-tag v-if="tag" :color="tag.color">{{ tag.label }}</a-tag>
</template>

<script setup lang="ts">
import type { ReviewStatus } from '../../composables/invoiceTypes'

const props = defineProps<{ status?: ReviewStatus }>()

const TAGS: Partial<Record<ReviewStatus, { color: string; label: string }>> = {
  pending: { color: 'blue', label: 'Pending review' },
  approved: { color: 'cyan', label: 'Approved' },
  changes_requested: { color: 'orange', label: 'Changes requested' },
}
const tag = computed(() => props.status && TAGS[props.status])
</script>

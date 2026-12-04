<template>
  <a-tag :color="tag.color">{{ tag.label }}</a-tag>
</template>

<script setup lang="ts">
import type { TemplateStatus } from '../../composables/invoiceTypes'

const props = defineProps<{ status: TemplateStatus }>()

const TAGS: Record<TemplateStatus, { color: string; label: string }> = {
  active: { color: 'green', label: 'Active' },
  paused: { color: 'orange', label: 'Paused' },
  completed: { color: 'default', label: 'Completed' },
}
const tag = computed(() => TAGS[props.status] ?? { color: 'default', label: props.status })
</script>

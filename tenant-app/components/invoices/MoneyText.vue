<template>
  <span class="tabular-nums whitespace-nowrap">{{ formatMoney(value) }}</span>
</template>

<script setup lang="ts">
import { formatMoney } from '../../composables/useMoney'

defineProps<{ value?: string | null }>()
</script>

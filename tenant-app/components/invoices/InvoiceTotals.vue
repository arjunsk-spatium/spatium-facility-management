<template>
  <div class="ml-auto max-w-sm space-y-1 text-gray-900 dark:text-gray-100" data-testid="invoice-totals">
    <div v-for="r in rows" :key="r.label" class="flex justify-between gap-6">
      <span class="text-gray-500 dark:text-gray-400">{{ r.label }}</span><MoneyText :value="r.value" />
    </div>
    <div class="flex justify-between gap-6">
      <span class="text-gray-500 dark:text-gray-400">Round-off</span>
      <span>{{ plus }}<MoneyText :value="invoice.round_off" /></span>
    </div>
    <div class="flex justify-between gap-6 border-t border-gray-200 dark:border-gray-700 pt-2 text-lg font-bold">
      <span>Grand total</span><MoneyText :value="invoice.grand_total" />
    </div>
    <p class="text-xs text-gray-500 dark:text-gray-400 mb-0">{{ invoice.amount_in_words }}</p>
  </div>
</template>

<script setup lang="ts">
import type { InvoiceDetail } from '../../composables/invoiceTypes'

const props = defineProps<{ invoice: InvoiceDetail }>()

const rows = computed(() => {
  const i = props.invoice
  return [
    { label: 'Subtotal', value: i.subtotal },
    ...(i.is_intra_state
      ? [{ label: 'CGST', value: i.cgst_total }, { label: 'SGST', value: i.sgst_total }]
      : [{ label: 'IGST', value: i.igst_total }]),
  ]
})
const plus = computed(() => (Number(props.invoice.round_off) > 0 ? '+' : ''))
</script>

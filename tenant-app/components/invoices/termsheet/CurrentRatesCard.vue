<template>
  <div class="space-y-2" data-testid="current-rates">
    <p v-if="!rates.length" class="text-gray-500 dark:text-gray-400 mb-0">No rates yet</p>
    <div v-for="r in rates" :key="r.charge_type" class="text-gray-900 dark:text-gray-100">
      <template v-if="r.slots === null">
        <span class="font-semibold">Current rent {{ formatMoney(r.current_monthly_rate) }}</span>
        <span v-if="r.periods_completed > 0" class="text-gray-500 dark:text-gray-400">
          (+{{ formatMoney(r.increase_since_start) }} after {{ r.periods_completed }}
          {{ stepName(r) }}{{ r.periods_completed === 1 ? '' : 's' }})
        </span>
      </template>
      <template v-else>
        {{ CHARGE_LABELS[r.charge_type] }}: {{ formatMoney(r.current_monthly_rate) }}/slot × {{ r.slots }} =
        <span class="font-semibold">{{ formatMoney(r.current_monthly_total) }}/month</span>
      </template>
      <div v-if="r.next_change_date" class="text-xs text-gray-500 dark:text-gray-400">
        Next: {{ formatMoney(r.next_rate) }} from {{ formatDisplayDate(r.next_change_date) }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { formatMoney } from '../../../composables/useMoney'
import { CHARGE_LABELS } from '../../../composables/useTermsheetForm'
import type { CurrentRate } from '../../../composables/invoiceTypes'

defineProps<{ rates: CurrentRate[] }>()
const { formatDisplayDate } = useDate()
const stepName = (r: CurrentRate) => (r.method === 'slab' ? 'rate change' : 'escalation')
</script>

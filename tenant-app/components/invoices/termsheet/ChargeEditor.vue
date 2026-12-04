<template>
  <a-card size="small" :title="title" :class="{ 'border-red-500!': error }">
    <a-radio-group v-model:value="charge.method" :disabled="disabled" class="mb-4!">
      <a-radio-button value="escalation">Escalation</a-radio-button>
      <a-radio-button value="slab">Slab</a-radio-button>
    </a-radio-group>

    <div v-if="charge.method === 'escalation'" class="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
      <a-form-item :label="type === 'rent' ? 'Base amount (per month)' : 'Base amount (per slot per month)'">
        <a-input v-model:value="charge.base_amount" prefix="₹" :disabled="disabled" />
      </a-form-item>
      <a-form-item label="Escalation (%)">
        <a-input v-model:value="charge.escalation_percent" :disabled="disabled" />
      </a-form-item>
      <a-form-item label="Every (months)">
        <a-input-number v-model:value="charge.escalation_period_months" :min="1" :precision="0" style="width: 100%"
          :disabled="disabled" />
      </a-form-item>
      <a-form-item label="Anchor date" extra="Defaults to the rent start. New versions keep the original anchor.">
        <a-date-picker v-model:value="charge.escalation_anchor_date" value-format="YYYY-MM-DD" format="DD-MM-YYYY"
          class="w-full" :disabled="disabled" />
      </a-form-item>
    </div>
    <SlabTable v-else :slabs="charge.slabs" :start="start" :end="end" :disabled="disabled" />

    <p v-if="error" class="text-red-500 mt-2 mb-0">{{ error }}</p>
  </a-card>
</template>

<script setup lang="ts">
import { CHARGE_LABELS, type ChargeForm } from '../../../composables/useTermsheetForm'
import type { ChargeType } from '../../../composables/invoiceTypes'

// `charge` is the parent's reactive form object and is edited in place
const props = defineProps<{
  type: ChargeType; charge: ChargeForm; start: string | null; end: string | null; disabled?: boolean; error?: string
}>()
const title = computed(() => CHARGE_LABELS[props.type])
</script>

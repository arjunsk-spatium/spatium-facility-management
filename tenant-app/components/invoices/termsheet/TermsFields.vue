<template>
  <div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
      <a-form-item label="Rent start date" required v-bind="item('rent_start_date')">
        <a-date-picker v-model:value="form.rent_start_date" value-format="YYYY-MM-DD" format="DD-MM-YYYY" class="w-full"
          :disabled="disabled" />
      </a-form-item>
      <a-form-item label="Rent end date" v-bind="item('rent_end_date')" extra="Required to activate">
        <a-date-picker v-model:value="form.rent_end_date" value-format="YYYY-MM-DD" format="DD-MM-YYYY" class="w-full"
          :disabled="disabled" />
      </a-form-item>
      <a-form-item label="4W parking slots" v-bind="item('four_wheeler_slots')">
        <a-input-number v-model:value="form.four_wheeler_slots" :min="0" :precision="0" style="width: 100%"
          :disabled="disabled" />
      </a-form-item>
      <a-form-item label="2W parking slots" v-bind="item('two_wheeler_slots')">
        <a-input-number v-model:value="form.two_wheeler_slots" :min="0" :precision="0" style="width: 100%"
          :disabled="disabled" />
      </a-form-item>
    </div>
    <slot />
    <div v-if="showCharges" class="flex flex-col gap-4 mb-4" data-testid="charges">
      <ChargeEditor v-for="type in activeChargeTypes(form)" :key="type" :type="type" :charge="form.charges[type]"
        :start="form.rent_start_date" :end="form.rent_end_date" :disabled="disabled" :error="errors[type]" />
      <p v-if="errors.charges" class="text-red-500 mb-0">{{ errors.charges }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { activeChargeTypes, type TermsheetFormState } from '../../../composables/useTermsheetForm'

// `form` is the parent's reactive form object and is edited in place
const props = withDefaults(defineProps<{
  form: Pick<TermsheetFormState, 'rent_start_date' | 'rent_end_date' | 'four_wheeler_slots' | 'two_wheeler_slots' | 'charges'>
  errors: Record<string, string>; disabled?: boolean; showCharges?: boolean
}>(), { showCharges: true })
const item = (k: string) => (props.errors[k] ? { validateStatus: 'error' as const, help: props.errors[k] } : {})
</script>

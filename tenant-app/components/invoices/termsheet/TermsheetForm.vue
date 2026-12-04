<template>
  <a-form layout="vertical">
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-x-4">
      <a-form-item label="Client" required v-bind="item('company')">
        <CompanySelect :model-value="form.company" :disabled="isEdit || readonly" @update:model-value="setCompany" />
      </a-form-item>
      <a-form-item label="Facility" required v-bind="item('facility')">
        <CompanyFacilitySelect v-model="form.facility" :company="form.company" :disabled="isEdit || readonly" />
      </a-form-item>
      <a-form-item label="Agreement reference" v-bind="item('agreement_reference')">
        <a-input v-model:value="form.agreement_reference" :disabled="readonly" />
      </a-form-item>
      <a-form-item label="Agreement date" v-bind="item('agreement_date')">
        <a-date-picker v-model:value="form.agreement_date" value-format="YYYY-MM-DD" format="DD-MM-YYYY" class="w-full"
          :disabled="readonly" />
      </a-form-item>
      <a-form-item label="Bank account" v-bind="item('bank_account')">
        <BankAccountSelect v-model="form.bank_account" :disabled="readonly" />
      </a-form-item>
      <a-form-item label="Security deposit" v-bind="item('security_deposit')">
        <a-input v-model:value="form.security_deposit" prefix="₹" :disabled="readonly" />
      </a-form-item>
    </div>
    <TermsFields :form="form" :errors="errors" :disabled="locked || readonly" />
    <a-form-item label="Notes" v-bind="item('notes')">
      <a-textarea v-model:value="form.notes" :rows="3" :disabled="readonly" />
    </a-form-item>
  </a-form>
</template>

<script setup lang="ts">
import type { TermsheetFormState } from '../../../composables/useTermsheetForm'

// `form` is the parent's reactive form object and is edited in place
const props = defineProps<{
  form: TermsheetFormState; errors: Record<string, string>; isEdit?: boolean; locked?: boolean; readonly?: boolean
}>()
const item = (k: string) => (props.errors[k] ? { validateStatus: 'error' as const, help: props.errors[k] } : {})
const setCompany = (id: string | null) => {
  props.form.company = id
  props.form.facility = null
}
</script>

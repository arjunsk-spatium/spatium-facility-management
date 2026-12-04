<template>
  <a-select :value="modelValue ?? undefined" :options="options" :loading="loading" :disabled="disabled || !company"
    :placeholder="company ? placeholder : 'Select a client first'" show-search option-filter-prop="label" allow-clear
    class="w-full" @change="(v: any) => emit('update:modelValue', v ?? null)" />
</template>

<script setup lang="ts">
import { useCompanyService } from '../../composables/companyService'

const props = withDefaults(defineProps<{
  modelValue?: string | null
  company?: string | null
  placeholder?: string
  disabled?: boolean
}>(), { placeholder: 'Select facility' })
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const { getCompanyFacilities } = useCompanyService()
const options = ref<{ value: string; label: string }[]>([])
const loading = ref(false)

// A client can be mapped to several towers of one facility: list the facility once
watch(() => props.company, async (company) => {
  options.value = []
  if (!company) return
  loading.value = true
  try {
    const mappings = await getCompanyFacilities(company)
    if (props.company !== company) return
    const byId = new Map(mappings.map(f => [f.facility_id, f.facility_name || 'Facility']))
    options.value = [...byId].map(([value, label]) => ({ value, label }))
  } catch (err) {
    console.error('Failed to load facilities:', err)
    message.error('Failed to load facilities')
  } finally {
    if (props.company === company) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <a-select :value="modelValue ?? undefined" :options="options" :loading="loading" :placeholder="placeholder"
    :disabled="disabled" show-search option-filter-prop="label" allow-clear class="w-full"
    @change="(v: any) => emit('update:modelValue', v ?? null)" />
</template>

<script setup lang="ts">
import { useIndianStates } from '../../composables/useIndianStates'

const props = withDefaults(defineProps<{
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
}>(), { placeholder: 'Select state' })
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const options = ref<{ value: string; label: string }[]>([])
const loading = ref(false)
const { loadStates } = useIndianStates()

const load = async () => {
  loading.value = true
  try {
    options.value = (await loadStates()).map(s => ({ value: s.id, label: s.state_code ? `${s.name} (${s.state_code})` : s.name }))
  } catch (err) {
    console.error('Failed to load states:', err)
    message.error('Failed to load states')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

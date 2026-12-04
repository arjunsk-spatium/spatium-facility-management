<template>
  <a-select :value="modelValue ?? undefined" :options="options" :loading="loading" :placeholder="placeholder"
    :disabled="disabled" show-search :filter-option="false" allow-clear class="w-full" @search="onSearch"
    @change="(v: any) => emit('update:modelValue', v ?? null)" />
</template>

<script setup lang="ts">
import { useCompanyService } from '../../composables/companyService'

const props = withDefaults(defineProps<{
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
}>(), { placeholder: 'Select client' })
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const { getAllCompanies, getCompanyById } = useCompanyService()
const results = ref<{ value: string; label: string }[]>([])
const selected = ref<{ value: string; label: string } | null>(null)
const loading = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let requestId = 0

// Keep the chosen client's label even when a search no longer returns it
const options = computed(() => {
  const s = selected.value
  return s && s.value === props.modelValue && !results.value.some(o => o.value === s.value)
    ? [s, ...results.value]
    : results.value
})

const load = async (search = '') => {
  const id = ++requestId
  loading.value = true
  try {
    const { companies } = await getAllCompanies({ page: 1, page_size: 100, search })
    if (id === requestId) results.value = companies.map(c => ({ value: String(c.id), label: c.name }))
  } catch (err) {
    console.error('Failed to load clients:', err)
    if (id === requestId) message.error('Failed to load clients')
  } finally {
    if (id === requestId) loading.value = false
  }
}

const resolveSelected = async () => {
  const id = props.modelValue
  if (!id || selected.value?.value === id) return
  const known = results.value.find(o => o.value === id)
  if (known) { selected.value = known; return }
  try {
    const company = await getCompanyById(id)
    if (company && props.modelValue === id) selected.value = { value: id, label: company.name }
  } catch (err) {
    console.error('Failed to load client:', err)
  }
}

const onSearch = (term: string) => {
  clearTimeout(timer)
  timer = setTimeout(() => load(term.trim()), 300)
}

onMounted(async () => {
  await load()
  await resolveSelected()
})
watch(() => props.modelValue, resolveSelected)
onBeforeUnmount(() => clearTimeout(timer))
</script>

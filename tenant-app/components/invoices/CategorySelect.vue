<template>
  <a-select :value="modelValue ?? undefined" :options="options" :loading="loading" :placeholder="placeholder"
    :disabled="disabled" show-search option-filter-prop="label" allow-clear class="w-full"
    @change="(v: any) => emit('update:modelValue', v ?? null)" />
</template>

<script setup lang="ts">
import { useInvoiceService, asList } from '../../composables/invoiceService'
import type { BillingChannel } from '../../composables/invoiceTypes'

const props = withDefaults(defineProps<{
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
  channel?: BillingChannel
}>(), { placeholder: 'Select category' })
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const options = ref<{ value: string; label: string }[]>([])
const loading = ref(false)
const { listCategories } = useInvoiceService()

const load = async () => {
  loading.value = true
  try {
    options.value = (asList(await listCategories(props.channel))).map(c => ({ value: c.id, label: c.name }))
  } catch (err) {
    console.error('Failed to load categories:', err)
    message.error('Failed to load categories')
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => props.channel, load)
</script>

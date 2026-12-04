<template>
  <a-select :value="modelValue ?? undefined" :options="options" :loading="loading" :placeholder="placeholder"
    :disabled="disabled" show-search option-filter-prop="label" allow-clear class="w-full"
    @change="(v: any) => emit('update:modelValue', v ?? null)" />
</template>

<script setup lang="ts">
import { useInvoiceService, asList } from '../../composables/invoiceService'
import { maskAccountNumber } from '../../composables/useMoney'

const props = withDefaults(defineProps<{
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
}>(), { placeholder: 'Tenant default' })
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const options = ref<{ value: string; label: string }[]>([])
const loading = ref(false)
const { listBankAccounts } = useInvoiceService()

const load = async () => {
  loading.value = true
  try {
    options.value = (asList(await listBankAccounts())).map(b => ({
      value: b.id,
      label: `${b.custom_title || b.bank_name} · ${maskAccountNumber(b.account_number)}${b.is_default_for_invoice ? ' (default)' : ''}`,
    }))
  } catch (err) {
    console.error('Failed to load bank accounts:', err)
    message.error('Failed to load bank accounts')
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

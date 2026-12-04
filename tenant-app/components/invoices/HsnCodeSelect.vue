<template>
  <a-select :value="modelValue" :options="options" :loading="loading" :disabled="disabled || !category"
    :status="unavailable ? 'error' : undefined" show-search option-filter-prop="label" class="w-full"
    @change="(v: any) => emit('update:modelValue', v ?? '')" />
  <div v-if="hint" class="text-xs text-yellow-700 dark:text-yellow-500 mt-1" data-testid="hsn-hint">
    {{ hint }}
    <NuxtLink v-if="can('tax', 'view')" :to="`/invoices/tax-settings?category=${category}`" target="_blank">Open Tax Settings</NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { isValidOn, useHsnCodes } from '../../composables/useHsnCodes'
import { useInvoicePermissions } from '../../composables/useInvoicePermissions'
import type { TaxSetting } from '../../composables/invoiceTypes'

const props = withDefaults(defineProps<{
  modelValue?: string            // '' = use the category default
  category?: string | null
  date?: string | null           // invoice date, or templateTaxDate() for recurring templates
  disabled?: boolean
}>(), { modelValue: '' })
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { loadCodes } = useHsnCodes()
const settings = ref<TaxSetting[]>([])
const loading = ref(false)
const loaded = ref(false)

const valid = computed(() => settings.value.filter(s => props.date && isValidOn(s, props.date)))
const unavailable = computed(() =>
  loaded.value && !!props.date && !!props.modelValue && !valid.value.some(s => s.hsn_sac_code === props.modelValue))

const { can } = useInvoicePermissions()
const { formatDisplayDate } = useDate()
const range = (s: TaxSetting) =>
  s.effective_to ? `${formatDisplayDate(s.effective_from)} – ${formatDisplayDate(s.effective_to)}` : `from ${formatDisplayDate(s.effective_from)}`

const hint = computed(() => {
  if (props.disabled || !loaded.value || !props.date) return ''
  if (!settings.value.length) return 'This category has no tax settings.'
  const on = formatDisplayDate(props.date)
  if (unavailable.value) return `${props.modelValue} has no tax setting on ${on}.`
  if (!valid.value.length) return `No HSN/SAC code is valid on ${on}.`
  if (!props.modelValue && !valid.value.some(s => s.is_default)) return `No default code on ${on}. Select a code.`
  return ''
})

const options = computed(() => {
  const label = (s: TaxSetting) => `${s.hsn_sac_code} – ${s.gst_rate}%`
  const known = loaded.value && !!props.date
  const def = valid.value.find(s => s.is_default)
  const list: { value: string; label: string; disabled?: boolean }[] = [
    { value: '', label: def ? `Use default (${label(def)})` : known ? 'Use default (none set)' : 'Use default' },
    ...valid.value.map(s => ({ value: s.hsn_sac_code, label: label(s) })),
  ]
  // Keep a saved code visible even when it has no setting on this date
  if (props.modelValue && !list.some(o => o.value === props.modelValue)) {
    list.push({ value: props.modelValue, label: known ? `${props.modelValue} – no tax setting` : props.modelValue })
  }
  // Show the other codes too, so it's clear why they can't be used on this date
  if (known) {
    for (const s of settings.value) {
      if (!list.some(o => o.value === s.hsn_sac_code)) {
        list.push({ value: s.hsn_sac_code, label: `${label(s)} (${range(s)})`, disabled: true })
      }
    }
  }
  return list
})

watch(() => props.category, async (category, previous) => {
  if (previous && props.modelValue) emit('update:modelValue', '')
  settings.value = []
  loaded.value = false
  loading.value = false
  if (!category) return
  loading.value = true
  try {
    const result = await loadCodes(category)
    if (props.category !== category) return
    settings.value = result
    loaded.value = true
  } catch (err) {
    console.error('Failed to load HSN/SAC codes:', err)
    if (props.category === category) message.error('Failed to load HSN/SAC codes')
  } finally {
    if (props.category === category) loading.value = false
  }
}, { immediate: true })
</script>

<template>
  <div class="space-y-3">
    <div v-for="(line, i) in lines" :key="line.key" data-testid="line"
      class="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
      <div class="flex justify-between items-center mb-2">
        <span class="font-medium text-gray-900 dark:text-gray-100">Line {{ i + 1 }}</span>
        <a-button type="text" size="small" danger :disabled="lines.length === 1" :aria-label="`Remove line ${i + 1}`"
          data-testid="remove-line" @click="lines.splice(i, 1)"><DeleteOutlined /></a-button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4">
        <a-form-item v-if="category === undefined" label="Category" required v-bind="err(i, 'category')">
          <CategorySelect v-model="line.category" channel="general" />
        </a-form-item>
        <a-form-item label="HSN/SAC" v-bind="err(i, 'hsn_sac_code')">
          <HsnCodeSelect v-model="line.hsn_sac_code" 
            :category="category === undefined ? line.category : category" :date="date" />
        </a-form-item>
        <a-form-item label="Item" required class="lg:col-span-2" v-bind="err(i, 'item')">
          <a-input v-model:value="line.item" :maxlength="255" />
        </a-form-item>
        <a-form-item label="Description" class="sm:col-span-2 lg:col-span-1" v-bind="err(i, 'description')">
          <a-input v-model:value="line.description" />
        </a-form-item>
        <a-form-item label="Quantity" required v-bind="err(i, 'quantity')">
          <a-input v-model:value="line.quantity" inputmode="decimal" />
        </a-form-item>
        <a-form-item label="Unit price" required v-bind="err(i, 'unit_price')">
          <a-input v-model:value="line.unit_price" inputmode="decimal" prefix="₹" />
        </a-form-item>
        <a-form-item label="Amount (est., before tax)">
          <MoneyText :value="estimateLineAmount(line.quantity, line.unit_price)" data-testid="estimate" />
        </a-form-item>
      </div>
    </div>
    <a-button type="dashed" block data-testid="add-line" @click="lines.push(emptyLine())">+ Add line</a-button>
  </div>
</template>

<script setup lang="ts">
import { DeleteOutlined } from '@ant-design/icons-vue'
import { estimateLineAmount } from '../../composables/useMoney'
import { emptyLine, type GeneralLineForm, type LineErrors } from '../../composables/useGeneralInvoiceForm'

// `lines` is the parent form's reactive array; rows are edited in place
// With `category` (even null), every line uses it and the category field is hidden: recurring templates
const props = withDefaults(defineProps<{
  lines: GeneralLineForm[]; errors?: LineErrors[]; date: string | null; category?: string | null
}>(), { category: undefined })

const err = (i: number, field: keyof GeneralLineForm) => {
  const help = props.errors?.[i]?.[field]
  return help ? { validateStatus: 'error' as const, help } : {}
}
</script>

<template>
  <a-table :columns="columns" :data-source="lines" row-key="line_no" size="small" :pagination="false"
    :scroll="{ x: 'max-content' }">
    <template #bodyCell="{ column, record }">
      <template v-if="column.key === 'item'">
        <div class="max-w-xs whitespace-normal">
          <div>{{ record.item }}</div>
          <div v-if="record.description" class="text-xs text-gray-500 dark:text-gray-400">{{ record.description }}</div>
          <div v-if="record.period_from" class="text-xs text-gray-500 dark:text-gray-400">
            {{ formatDisplayDate(record.period_from) }} – {{ formatDisplayDate(record.period_to) }}
            <template v-if="record.days_billed != null">· {{ record.days_billed }}/{{ record.days_in_month }} days</template>
          </div>
        </div>
      </template>
      <template v-else-if="column.key === 'quantity'">{{ trimZeros(record.quantity) }}</template>
      <template v-else-if="column.rate">
        <MoneyText :value="record[column.key as string]" />
        <div class="text-xs text-gray-500 dark:text-gray-400">{{ trimZeros(record[column.rate]) }}%</div>
      </template>
      <MoneyText v-else-if="column.money" :value="record[column.key as string]" />
    </template>
  </a-table>
</template>

<script setup lang="ts">
import type { InvoiceLine } from '../../composables/invoiceTypes'

const props = defineProps<{ lines: InvoiceLine[]; isIntraState: boolean }>()
const { formatDisplayDate } = useDate()

const trimZeros = (v: string | null) => (v && v.includes('.') ? v.replace(/\.?0+$/, '') : v ?? '')

const tax = (name: 'cgst' | 'sgst' | 'igst') =>
  ({ title: name.toUpperCase(), key: `${name}_amount`, rate: `${name}_rate`, align: 'right' as const })
const columns = computed<any[]>(() => [
  { title: '#', dataIndex: 'line_no', key: 'line_no' },
  { title: 'Item', key: 'item' },
  { title: 'Category', dataIndex: 'category_name', key: 'category_name' },
  { title: 'HSN/SAC', dataIndex: 'hsn_sac_code', key: 'hsn_sac_code' },
  { title: 'Qty', key: 'quantity', align: 'right' },
  { title: 'Rate', key: 'unit_price', money: true, align: 'right' },
  { title: 'Taxable', key: 'amount', money: true, align: 'right' },
  ...(props.isIntraState ? [tax('cgst'), tax('sgst')] : [tax('igst')]),
  { title: 'Total', key: 'line_total', money: true, align: 'right' },
])
</script>

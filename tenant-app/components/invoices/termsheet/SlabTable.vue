<template>
  <div>
    <a-table :columns="columns" :data-source="rows" row-key="index" size="small" :pagination="false"
      :scroll="{ x: 'max-content' }">
      <template #bodyCell="{ column, record }">
        <a-date-picker v-if="column.key === 'from_date'" v-model:value="slabs[record.index]!.from_date"
          value-format="YYYY-MM-DD" format="DD-MM-YYYY" :disabled="disabled" />
        <a-date-picker v-else-if="column.key === 'to_date'" v-model:value="slabs[record.index]!.to_date"
          value-format="YYYY-MM-DD" format="DD-MM-YYYY" :disabled="disabled" />
        <a-input v-else-if="column.key === 'monthly_amount'" v-model:value="slabs[record.index]!.monthly_amount"
          prefix="₹" :disabled="disabled" />
        <a-button v-else-if="column.key === 'remove'" type="text" danger size="small" :disabled="disabled"
          @click="slabs.splice(record.index, 1)">Remove</a-button>
      </template>
    </a-table>
    <p v-if="problem" class="text-red-500 mt-2 mb-0" data-testid="slab-error">
      Row {{ problem.index + 1 }}: {{ problem.message }}
    </p>
    <a-button v-if="!disabled" class="mt-2!" size="small" data-testid="add-slab" @click="add">Add row</a-button>
  </div>
</template>

<script setup lang="ts">
import { findSlabError, nextSlab, type SlabForm } from '../../../composables/useTermsheetForm'

// `slabs` is the parent's reactive form array and is edited in place
const props = defineProps<{ slabs: SlabForm[]; start: string | null; end: string | null; disabled?: boolean }>()

const columns = [
  { title: 'From', key: 'from_date' },
  { title: 'To', key: 'to_date' },
  { title: 'Monthly amount', key: 'monthly_amount' },
  { title: '', key: 'remove' },
]
const rows = computed(() => props.slabs.map((s, index) => ({ ...s, index })))
const problem = computed(() => findSlabError(props.slabs, props.start, props.end))
const add = () => props.slabs.push(nextSlab(props.slabs, props.start, props.end))
</script>

<template>
  <a-card :loading="loading" data-testid="termsheets-card">
    <template #title>
      <div class="flex justify-between items-center">
        <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">Termsheets</span>
        <NuxtLink v-if="can('termsheet', 'create')" :to="`/invoices/termsheets/new?company=${companyId}`">
          <a-button type="primary" size="small">+ Termsheet</a-button>
        </NuxtLink>
      </div>
    </template>
    <a-alert v-if="error" type="error" show-icon :message="error" />
    <p v-else-if="!groups.length" class="text-center text-gray-500 dark:text-gray-400 py-4 mb-0">No termsheets yet</p>
    <div v-for="g in groups" v-else :key="g.facility" class="mb-4 last:mb-0">
      <div class="font-medium mb-2 dark:text-gray-100">{{ g.name }}</div>
      <p v-if="!g.active.length" class="text-gray-500 dark:text-gray-400 text-sm mb-2">No active termsheet</p>
      <div v-for="t in visible(g)" :key="t.id" class="p-3 mb-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
        <div class="flex flex-wrap items-center gap-2 mb-1 dark:text-gray-100">
          <span class="font-semibold">v{{ t.version }}</span>
          <TermsheetStatusTag :status="t.status" />
          <span v-if="t.agreement_reference">{{ t.agreement_reference }}</span>
          <span class="text-gray-500 dark:text-gray-400 text-sm">
            {{ formatDisplayDate(t.rent_start_date) }} → {{ formatDisplayDate(t.rent_end_date) }}
          </span>
        </div>
        <div class="text-sm text-gray-500 dark:text-gray-400 mb-2">
          <span v-if="t.bank_account_details">
            {{ t.bank_account_details.bank_name }} · {{ t.bank_account_details.account_number_masked }}
          </span>
          <span v-else>Tenant default bank account</span>
          <span v-if="t.security_deposit"> · Deposit {{ formatMoney(t.security_deposit) }}</span>
        </div>
        <CurrentRatesCard v-if="t.status === 'active'" :rates="t.current_rates" />
        <div class="flex gap-4 mt-2">
          <NuxtLink :to="`/invoices/termsheets/${t.id}`">Open</NuxtLink>
          <NuxtLink v-if="t.status === 'active' && can('invoice', 'create')" :to="`/invoices/rent/new?termsheet=${t.id}`">Raise rent invoice</NuxtLink>
        </div>
      </div>
      <a-button v-if="g.history.length" type="link" size="small" class="px-0" @click="toggle(g.facility)">
        {{ expanded.has(g.facility) ? 'Hide history' : `History (${g.history.length})` }}
      </a-button>
    </div>
  </a-card>
</template>

<script setup lang="ts">
import { fetchAll, useInvoiceService } from '../../../composables/invoiceService'
import { useInvoicePermissions } from '../../../composables/useInvoicePermissions'
import { toInvoiceError } from '../../../composables/useInvoiceErrors'
import { formatMoney } from '../../../composables/useMoney'
import type { Termsheet } from '../../../composables/invoiceTypes'

interface Group { facility: string; name: string; active: Termsheet[]; history: Termsheet[] }

const props = defineProps<{ companyId: string }>()
const { listTermsheets } = useInvoiceService()
const { formatDisplayDate } = useDate()
const { can } = useInvoicePermissions()

const termsheets = ref<Termsheet[]>([])
const loading = ref(false)
const error = ref('')
const expanded = ref(new Set<string>())

const groups = computed<Group[]>(() => {
  const map = new Map<string, Group>()
  for (const t of termsheets.value) {
    if (!map.has(t.facility)) map.set(t.facility, { facility: t.facility, name: t.facility_name, active: [], history: [] })
    map.get(t.facility)![t.status === 'active' ? 'active' : 'history'].push(t)
  }
  return [...map.values()]
})
const visible = (g: Group) => (expanded.value.has(g.facility) ? [...g.active, ...g.history] : g.active)
const toggle = (id: string) => { if (!expanded.value.delete(id)) expanded.value.add(id) }

onMounted(async () => {
  loading.value = true
  try {
    termsheets.value = await fetchAll(q => listTermsheets({ ...q, company: props.companyId }))
  } catch (err) {
    error.value = toInvoiceError(err).message
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <a-alert v-if="error" type="error" show-icon :message="error.message" data-testid="invoice-error">
    <template v-if="links.length || conflicts.length" #description>
      <!-- New tab, so an unsaved form isn't lost -->
      <div v-for="l in links" :key="l.to">
        <NuxtLink :to="l.to" target="_blank">{{ l.label }}</NuxtLink>
      </div>
      <div v-for="c in conflicts" :key="c.invoice_id">
        <NuxtLink :to="`/invoices/${c.invoice_id}`" target="_blank">{{ c.invoice_number }}</NuxtLink>
        ({{ c.status }}) · {{ c.charge_types.map(t => CHARGE_LABELS[t] ?? t).join(', ') }}
      </div>
    </template>
  </a-alert>
</template>

<script setup lang="ts">
import { CHARGE_LABELS } from '../../composables/useTermsheetForm'
import { useInvoicePermissions } from '../../composables/useInvoicePermissions'
import type { ChargeType } from '../../composables/invoiceTypes'
import type { InvoiceApiError } from '../../composables/useInvoiceErrors'

const props = defineProps<{
  error: InvoiceApiError | null
  companyId?: string | null
  facilityId?: string | null
  rent?: boolean
}>()

const { can } = useInvoicePermissions()

const conflicts = computed<{ invoice_id: string; invoice_number: string; status: string; charge_types: ChargeType[] }[]>(
  () => props.error?.details.conflicts ?? [])

const links = computed<{ to: string; label: string }[]>(() => {
  const e = props.error
  switch (e?.code) {
    case 'TAX_SETTING_MISSING':
      if (!can('tax', 'view')) return []
      return [{ to: `/invoices/tax-settings${e.details.category_id ? `?category=${e.details.category_id}` : ''}`, label: 'Open Tax Settings' }]
    case 'SELLER_STATE_MISSING':
    case 'SELLER_GSTIN_MISSING':
    case 'INVOICE_PREFIX_NOT_CONFIGURED':
    case 'INVOICE_NUMBER_TOO_LONG':
      return [{ to: '/configure?tab=invoicing', label: 'Open invoicing settings' }]
    case 'POS_MISSING':
      if (props.rent) return props.facilityId ? [{ to: `/facilities/${props.facilityId}/edit`, label: "Set the facility's state" }] : []
      return props.companyId ? [{ to: `/companies/${props.companyId}/edit`, label: "Set the client's billing state" }] : []
    default:
      return []
  }
})
</script>

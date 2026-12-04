<template>
  <a-card>
    <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 text-sm text-gray-900 dark:text-gray-100">
      <div>
        <div :class="heading">Seller</div>
        <div class="font-semibold">{{ invoice.seller_name || '—' }}</div>
        <div class="whitespace-pre-line">{{ invoice.seller_address }}</div>
        <div>GSTIN: {{ invoice.seller_gstin || '—' }}</div>
        <div>State: {{ state(invoice.seller_state_name, invoice.seller_state_code) }}</div>
      </div>
      <div>
        <div :class="heading">Buyer</div>
        <div class="font-semibold">{{ invoice.buyer_name || '—' }}</div>
        <div class="whitespace-pre-line">{{ invoice.buyer_billing_address }}</div>
        <div v-if="invoice.buyer_shipping_address" class="whitespace-pre-line">
          <span class="text-gray-500 dark:text-gray-400">Ship to:</span> {{ invoice.buyer_shipping_address }}
        </div>
        <div>GSTIN: {{ invoice.buyer_gstin || '—' }}</div>
        <div>State: {{ state(invoice.buyer_state_name, invoice.buyer_state_code) }}</div>
      </div>
      <div>
        <div :class="heading">Place of supply</div>
        <div>{{ state(invoice.place_of_supply?.name, invoice.place_of_supply?.state_code) }}</div>
        <a-tag>{{ invoice.is_intra_state ? 'Intra-state' : 'Inter-state' }}</a-tag>
        <a-tag v-if="invoice.place_of_supply_overridden" color="orange">POS overridden</a-tag>
      </div>
      <div>
        <div :class="heading">Bank</div>
        <template v-if="invoice.bank_details">
          <div>{{ invoice.bank_details.bank_name }}</div>
          <div>{{ invoice.bank_details.account_name }}</div>
          <div>{{ invoice.bank_details.account_number_masked }}</div>
          <div>IFSC: {{ invoice.bank_details.ifsc_code }}</div>
          <div>{{ invoice.bank_details.branch }}</div>
        </template>
        <div v-else>—</div>
      </div>
    </div>
  </a-card>
</template>

<script setup lang="ts">
import type { InvoiceDetail } from '../../composables/invoiceTypes'

defineProps<{ invoice: InvoiceDetail }>()
const heading = 'text-xs uppercase tracking-wide mb-1 text-gray-500 dark:text-gray-400'
const state = (name?: string | null, code?: string | null) => (name ? (code ? `${name} (${code})` : name) : '—')
</script>

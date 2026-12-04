<template>
  <div class="flex flex-col gap-6">
    <a-alert v-if="loadError" type="error" show-icon :message="loadError">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>
    <div v-else-if="!termsheet" class="flex justify-center p-12"><a-spin size="large" /></div>

    <template v-else>
      <div class="flex flex-wrap justify-between gap-4">
        <div>
          <NuxtLink to="/invoices/termsheets">← Termsheets</NuxtLink>
          <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-1">
            {{ termsheet.company_name }} · {{ termsheet.facility_name }}
          </h1>
          <a-space wrap>
            <span class="font-semibold dark:text-gray-100">v{{ termsheet.version }}</span>
            <TermsheetStatusTag :status="termsheet.status" />
            <a-tag v-if="termsheet.is_locked"><LockOutlined /> Locked</a-tag>
            <NuxtLink v-if="termsheet.previous_version" :to="`/invoices/termsheets/${termsheet.previous_version}`">
              Previous version
            </NuxtLink>
          </a-space>
        </div>
        <a-space wrap>
          <template v-if="termsheet.status === 'draft'">
            <a-popconfirm v-if="can('termsheet', 'delete')" title="Delete this draft?" ok-text="Delete" @confirm="remove">
              <a-button danger data-testid="delete">Delete</a-button>
            </a-popconfirm>
            <a-popconfirm v-if="can('termsheet', 'activate')" title="Activate this termsheet?" ok-text="Activate" :disabled="dirty" @confirm="activate">
              <a-button :disabled="dirty" :loading="activating" data-testid="activate"
                :title="dirty ? 'Save your changes first' : undefined">Activate</a-button>
            </a-popconfirm>
          </template>
          <template v-else-if="termsheet.status === 'active'">
            <NuxtLink v-if="can('invoice', 'create')" :to="`/invoices/rent/new?termsheet=${termsheet.id}`"><a-button>Raise rent invoice</a-button></NuxtLink>
            <a-button v-if="can('termsheet', 'new_version')" :disabled="dirty"
              :title="dirty ? 'Save your changes first' : undefined" data-testid="new-version"
              @click="versionOpen = true">New version</a-button>
          </template>
          <a-button v-if="!readonly" type="primary" :disabled="!dirty" :loading="saving" data-testid="save"
            @click="save">Save</a-button>
        </a-space>
      </div>

      <TermsheetErrorAlert :error="apiError" />
      <a-alert v-if="termsheet.is_locked && !readonly" type="info" show-icon data-testid="lock-alert"
        message="This termsheet is used by a submitted invoice. Create a new version to change commercial terms." />
      <a-alert v-if="termsheet.status === 'draft' && termsheet.previous_version" type="info" show-icon
        message="Activating this version marks the previous one superseded and ends it the day before this start date." />

      <a-row :gutter="[24, 24]">
        <a-col :xs="24" :lg="14">
          <a-card title="Terms">
            <TermsheetForm :form="form" :errors="errors" is-edit :locked="termsheet.is_locked" :readonly="readonly" />
          </a-card>
        </a-col>
        <a-col :xs="24" :lg="10">
          <div class="flex flex-col gap-6">
            <a-card title="Current rates"><CurrentRatesCard :rates="termsheet.current_rates" /></a-card>
            <a-card title="Documents">
              <TermsheetDocuments :can-upload="can('termsheet', 'update')" :termsheet-id="termsheet.id" :company-id="termsheet.company" />
            </a-card>
          </div>
        </a-col>
        <a-col :span="24">
          <a-card title="Schedule preview"><SchedulePreviewTable ref="schedule" :termsheet-id="termsheet.id" /></a-card>
        </a-col>
      </a-row>

      <NewVersionModal v-model:open="versionOpen" :termsheet="termsheet" @created="onVersionCreated" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { LockOutlined } from '@ant-design/icons-vue'
import { useInvoiceService } from '../../../../composables/invoiceService'
import { useInvoicePermissions } from '../../../../composables/useInvoicePermissions'
import { toInvoiceError, type InvoiceApiError } from '../../../../composables/useInvoiceErrors'
import {
  buildTermsheet, buildUnlockedFields, termsheetFieldErrors, toTermsheetForm, validateTermsheet,
} from '../../../../composables/useTermsheetForm'
import type { Termsheet } from '../../../../composables/invoiceTypes'

definePageMeta({ middleware: 'auth' })

const service = useInvoiceService()
const id = useRoute().params.id as string

const termsheet = ref<Termsheet | null>(null)
const form = reactive(toTermsheetForm())
const snapshot = ref('')
const errors = ref<Record<string, string>>({})
const apiError = ref<InvoiceApiError | null>(null)
const loadError = ref('')
const saving = ref(false)
const activating = ref(false)
const versionOpen = ref(false)
const schedule = ref<{ load: () => Promise<void> } | null>(null)

const { can } = useInvoicePermissions()
const readonly = computed(() =>
  !can('termsheet', 'update') || ['superseded', 'expired'].includes(termsheet.value?.status ?? ''))
const dirty = computed(() => JSON.stringify(form) !== snapshot.value)

const apply = (t: Termsheet) => {
  termsheet.value = t
  Object.assign(form, toTermsheetForm(t))
  snapshot.value = JSON.stringify(form)
  errors.value = {}
  apiError.value = null
}

const load = async () => {
  loadError.value = ''
  try {
    apply(await service.getTermsheet(id))
  } catch (err) {
    loadError.value = toInvoiceError(err).message
  }
}

const fail = (err: unknown) => {
  apiError.value = toInvoiceError(err)
  errors.value = termsheetFieldErrors(apiError.value)
}

const save = async () => {
  if (saving.value || !termsheet.value) return
  const locked = termsheet.value.is_locked
  const e = validateTermsheet(form)
  errors.value = locked ? (e.security_deposit ? { security_deposit: e.security_deposit } : {}) : e
  if (Object.keys(errors.value).length) return
  saving.value = true
  apiError.value = null
  try {
    apply(await service.updateTermsheet(id, locked ? buildUnlockedFields(form) : buildTermsheet(form)))
    message.success('Termsheet saved')
    schedule.value?.load()
  } catch (err) {
    fail(err)
    // An invoice was submitted after this page loaded
    if (apiError.value?.code === 'TERMSHEET_LOCKED') {
      termsheet.value = { ...termsheet.value, is_locked: true }
      versionOpen.value = termsheet.value.status === 'active' && can('termsheet', 'new_version')
    }
  } finally {
    saving.value = false
  }
}

const activate = async () => {
  activating.value = true
  apiError.value = null
  try {
    apply(await service.activateTermsheet(id))
    message.success('Termsheet activated')
  } catch (err) {
    fail(err)
  } finally {
    activating.value = false
  }
}

const remove = async () => {
  try {
    await service.deleteTermsheet(id)
    message.success('Termsheet deleted')
    await navigateTo('/invoices/termsheets')
  } catch (err) {
    fail(err)
  }
}

const onVersionCreated = (t: Termsheet) => {
  message.success(`Version ${t.version} created as a draft. Review and activate it.`)
  return navigateTo(`/invoices/termsheets/${t.id}`)
}

onMounted(load)
</script>

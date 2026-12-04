<template>
  <div class="flex flex-col gap-6">
    <h2 class="text-xl font-semibold dark:text-white">Invoicing</h2>

    <a-alert v-if="loadError" type="error" show-icon :message="loadError">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>

    <a-spin v-else :spinning="loading">
      <div v-if="loaded" class="flex flex-col gap-6">
        <a-card size="small" title="Setup checklist" data-testid="checklist">
          <ul class="list-none p-0 m-0 space-y-2">
            <li v-for="item in checklist" :key="item.label" class="flex items-center gap-2">
              <CheckCircleOutlined v-if="item.done" class="text-green-600" aria-label="Done" />
              <CloseCircleOutlined v-else class="text-red-500" aria-label="Missing" />
              <span class="dark:text-gray-200">{{ item.label }}</span>
            </li>
            <li v-for="item in manualChecks" :key="item.label" class="flex items-center gap-2">
              <InfoCircleOutlined class="text-gray-400" aria-label="Check manually" />
              <NuxtLink :to="item.to">{{ item.label }}</NuxtLink>
            </li>
          </ul>
        </a-card>

        <a-card size="small" title="Seller details">
          <a-form layout="vertical" :disabled="!canUpdate">
            <a-form-item label="GSTIN" v-bind="fieldProps(piiErrors, 'gstin')">
              <a-input :value="pii.gstin" :maxlength="15" placeholder="Enter GSTIN" data-testid="seller-gstin"
                @update:value="(v: string) => (pii.gstin = v.toUpperCase())" />
            </a-form-item>
            <a-form-item label="Registered address" v-bind="fieldProps(piiErrors, 'address')">
              <a-textarea v-model:value="pii.address" :rows="3" />
            </a-form-item>
            <a-form-item label="State" v-bind="fieldProps(piiErrors, 'state')"
              extra="Decides CGST + SGST (same state) or IGST (different state).">
              <StateSelect v-model="pii.state" :disabled="!canUpdate" />
            </a-form-item>
            <a-button v-if="canUpdate" type="primary" :loading="savingPii" data-testid="save-seller" @click="savePii">
              Save seller details
            </a-button>
          </a-form>
        </a-card>

        <a-card size="small" title="Numbering and terms">
          <a-form layout="vertical" :disabled="!canUpdate">
            <a-form-item label="Invoice prefix" v-bind="fieldProps(configErrors, 'invoice_prefix')"
              :extra="`Example: ${config.invoice_prefix || 'PREFIX'}/26-27/00001`">
              <a-input :value="config.invoice_prefix" :maxlength="4" data-testid="invoice-prefix"
                @update:value="(v: string) => (config.invoice_prefix = v.toUpperCase())" />
            </a-form-item>
            <a-form-item label="Default payment terms (days)"
              v-bind="fieldProps(configErrors, 'invoice_payment_terms_days')" extra="Due date = invoice date + N days">
              <a-input-number v-model:value="config.invoice_payment_terms_days" :min="0" :precision="0" />
            </a-form-item>
            <a-form-item label="Approval before submitting" v-bind="fieldProps(configErrors, 'invoice_approval_required')"
              extra="A second person must approve each invoice. At least two people are needed for every invoice type.">
              <a-switch v-model:checked="config.invoice_approval_required" data-testid="approval-required" />
            </a-form-item>
            <a-button v-if="canUpdate" type="primary" :loading="savingConfig" data-testid="save-config"
              @click="saveConfig">
              Save numbering and terms
            </a-button>
          </a-form>
        </a-card>

        <a-card size="small" title="Bank accounts">
          <template v-if="canCreate" #extra>
            <a-button size="small" type="primary" data-testid="add-bank" @click="openBank()">Add account</a-button>
          </template>
          <a-table :columns="bankColumns" :data-source="banks" row-key="id" size="small" :pagination="false"
            :scroll="{ x: 'max-content' }">
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'account_number'">{{ maskAccountNumber(record.account_number) }}</template>
              <template v-else-if="column.key === 'default'">
                <a-radio :checked="record.is_default_for_invoice" :disabled="!canUpdate || settingDefault"
                  :aria-label="`Use ${record.bank_name} as the invoice default`" @change="setDefault(record.id)" />
              </template>
              <template v-else-if="column.key === 'actions'">
                <a-button v-if="canUpdate" type="link" size="small"
                  @click="openBank(record as TenantBankAccount)">Edit</a-button>
                <a-popconfirm v-if="canDelete" title="Delete this bank account?" ok-text="Delete"
                  @confirm="removeBank(record.id)">
                  <a-button type="link" size="small" danger>Delete</a-button>
                </a-popconfirm>
              </template>
            </template>
          </a-table>
        </a-card>
      </div>
    </a-spin>

    <a-modal v-model:open="bankOpen" :title="editingBankId ? 'Edit bank account' : 'Add bank account'" ok-text="Save"
      :confirm-loading="savingBank" destroy-on-close @ok="saveBank">
      <a-form layout="vertical">
        <a-form-item v-for="f in bankFields" :key="f.key" :label="f.label" :required="isRequired(f)"
          v-bind="fieldProps(bankErrors, f.key)" :extra="f.key === 'account_number' && editingBankId
            ? `Leave blank to keep ${editingMasked}` : undefined">
          <a-input v-model:value="bank[f.key]" :maxlength="f.max" autocomplete="off" />
        </a-form-item>
        <a-checkbox v-model:checked="bank.is_default_for_invoice">Use as the invoice default</a-checkbox>
      </a-form>
    </a-modal>
  </div>
</template>

<script setup lang="ts">
import { CheckCircleOutlined, CloseCircleOutlined, InfoCircleOutlined } from '@ant-design/icons-vue'
import { useTenantService } from '../../composables/tenantService'
import { useInvoiceService, asList } from '../../composables/invoiceService'
import { useInvoicePermissions } from '../../composables/useInvoicePermissions'
import { toInvoiceError } from '../../composables/useInvoiceErrors'
import { maskAccountNumber } from '../../composables/useMoney'
import { GSTIN_PATTERN } from '../../composables/useGstin'
import type { TenantBankAccount, TenantPII } from '../../composables/invoiceTypes'

// These are Configure permissions; access to the tab itself is gated on the invoices module.
const props = defineProps<{ canCreate?: boolean; canUpdate?: boolean; canDelete?: boolean }>()

const tenantService = useTenantService()
const invoiceService = useInvoiceService()

type Errors = Record<string, string>
const fieldProps = (errors: Errors, key: string) =>
  errors[key] ? { validateStatus: 'error' as const, help: errors[key] } : {}

/** Put backend field errors next to their inputs, and always show the message. */
const showError = (err: unknown): Errors => {
  const e = toInvoiceError(err)
  message.error(e.message)
  return Object.fromEntries(Object.entries(e.fields).map(([k, v]) => [k, v.join(' ')]))
}

const pickPii = (d: TenantPII | null) => ({ gstin: d?.gstin ?? '', address: d?.address ?? '', state: d?.state ?? null })
const pickConfig = (d: { invoice_prefix?: string; invoice_payment_terms_days?: number; invoice_approval_required?: boolean } | null) => ({
  invoice_prefix: d?.invoice_prefix ?? '',
  invoice_payment_terms_days: (d?.invoice_payment_terms_days ?? 0) as number | null,
  invoice_approval_required: d?.invoice_approval_required ?? false,
})

// form state + last saved state (the checklist reflects what is saved, and only changes are sent)
const pii = reactive(pickPii(null))
const savedPii = ref(pickPii(null))
const config = reactive(pickConfig(null))
const savedConfig = ref(pickConfig(null))
const banks = ref<TenantBankAccount[]>([])

const loading = ref(false)
const loaded = ref(false)
const loadError = ref('')

const applyPii = (d: TenantPII | null) => { savedPii.value = pickPii(d); Object.assign(pii, savedPii.value) }
const applyConfig = (d: any) => { savedConfig.value = pickConfig(d); Object.assign(config, savedConfig.value) }
const loadBanks = async () => { banks.value = asList(await invoiceService.listBankAccounts()) }

const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const [p, c] = await Promise.all([
      invoiceService.getTenantPII(),
      tenantService.getTenantConfig(tenantService.getCurrentTenantId()),
      loadBanks(),
    ])
    applyPii(p)
    applyConfig(c)
    loaded.value = true
  } catch (err) {
    loadError.value = toInvoiceError(err).message
  } finally {
    loading.value = false
  }
}

const changed = <T extends Record<string, any>>(now: T, saved: T): Partial<T> =>
  Object.fromEntries(Object.entries(now).filter(([k, v]) => v !== saved[k])) as Partial<T>

// --- seller ---
const savingPii = ref(false)
const piiErrors = ref<Errors>({})
const savePii = async () => {
  pii.gstin = pii.gstin.trim()
  piiErrors.value = {}
  // The backend can't clear a GSTIN once it is set
  if (!pii.gstin && savedPii.value.gstin) piiErrors.value = { gstin: 'GSTIN cannot be removed, only changed' }
  else if (pii.gstin && !GSTIN_PATTERN.test(pii.gstin)) piiErrors.value = { gstin: 'Please enter a valid GSTIN!' }
  if (piiErrors.value.gstin) return
  const body = changed({ ...pii }, savedPii.value)
  if (!Object.keys(body).length) { message.info('No changes to save'); return }
  savingPii.value = true
  try {
    await invoiceService.updateTenantPII(body)
    savedPii.value = { ...savedPii.value, ...body }
    message.success('Seller details saved')
  } catch (err) {
    piiErrors.value = showError(err)
  } finally {
    savingPii.value = false
  }
}

// --- numbering ---
const savingConfig = ref(false)
const configErrors = ref<Errors>({})
const saveConfig = async () => {
  config.invoice_prefix = config.invoice_prefix.trim()
  const errors: Errors = {}
  if (!/^[A-Z0-9]{1,4}$/.test(config.invoice_prefix)) errors.invoice_prefix = 'Use 1 to 4 letters or digits'
  if (config.invoice_payment_terms_days == null) errors.invoice_payment_terms_days = 'Enter a number of days'
  configErrors.value = errors
  if (Object.keys(errors).length) return
  const body = changed({ ...config }, savedConfig.value)
  if (!Object.keys(body).length) { message.info('No changes to save'); return }
  savingConfig.value = true
  try {
    await tenantService.updateTenantConfig(tenantService.getCurrentTenantId(), body as any)
    savedConfig.value = { ...savedConfig.value, ...body }
    message.success('Numbering and terms saved')
  } catch (err) {
    configErrors.value = showError(err)
  } finally {
    savingConfig.value = false
  }
}

// --- bank accounts ---
type BankTextKey = 'custom_title' | 'bank_name' | 'account_name' | 'account_number' | 'ifsc_code' | 'branch'
interface BankField { key: BankTextKey; label: string; required: boolean; max: number }
const bankFields: BankField[] = [
  { key: 'custom_title', label: 'Title', required: false, max: 255 },
  { key: 'bank_name', label: 'Bank', required: true, max: 255 },
  { key: 'account_name', label: 'Account name', required: true, max: 255 },
  { key: 'account_number', label: 'Account number', required: true, max: 34 },
  { key: 'ifsc_code', label: 'IFSC code', required: true, max: 20 },
  { key: 'branch', label: 'Branch', required: false, max: 255 },
]
const bankColumns = computed(() => [
  { title: 'Title', dataIndex: 'custom_title', key: 'custom_title' },
  { title: 'Bank', dataIndex: 'bank_name', key: 'bank_name' },
  { title: 'Account name', dataIndex: 'account_name', key: 'account_name' },
  { title: 'Account number', key: 'account_number' },
  { title: 'IFSC', dataIndex: 'ifsc_code', key: 'ifsc_code' },
  { title: 'Branch', dataIndex: 'branch', key: 'branch' },
  { title: 'Default', key: 'default' },
  ...(props.canUpdate || props.canDelete ? [{ title: 'Actions', key: 'actions' }] : []),
])

const emptyBank = () => ({
  custom_title: '', bank_name: '', account_name: '', account_number: '', ifsc_code: '', branch: '',
  is_default_for_invoice: false,
})
const bank = reactive(emptyBank())
const bankOpen = ref(false)
const editingBankId = ref<string | null>(null)
const editingMasked = ref('')
const savingBank = ref(false)
const settingDefault = ref(false)
const bankErrors = ref<Errors>({})

const isRequired = (f: BankField) => f.required && !(f.key === 'account_number' && editingBankId.value)

const openBank = (b?: TenantBankAccount) => {
  Object.assign(bank, emptyBank(), b && {
    custom_title: b.custom_title, bank_name: b.bank_name, account_name: b.account_name,
    ifsc_code: b.ifsc_code, branch: b.branch, is_default_for_invoice: b.is_default_for_invoice,
  })
  editingBankId.value = b?.id ?? null
  editingMasked.value = b ? maskAccountNumber(b.account_number) : ''
  bankErrors.value = {}
  bankOpen.value = true
}

const saveBank = async () => {
  if (savingBank.value) return
  const body = { ...bank }
  for (const f of bankFields) body[f.key] = body[f.key].trim()
  body.ifsc_code = body.ifsc_code.toUpperCase()
  bankErrors.value = Object.fromEntries(
    bankFields.filter(f => isRequired(f) && !body[f.key]).map(f => [f.key, `${f.label} is required`]))
  if (Object.keys(bankErrors.value).length) return
  savingBank.value = true
  try {
    if (editingBankId.value) {
      const { account_number, ...rest } = body
      await tenantService.updateBankAccount(editingBankId.value, account_number ? body : rest)
    } else {
      await tenantService.createBankAccount(body)
    }
    bankOpen.value = false
    message.success('Bank account saved')
  } catch (err) {
    bankErrors.value = showError(err)
    return
  } finally {
    savingBank.value = false
  }
  await refreshBanks()
}

// Setting one default un-flags the others on the server, so always refetch
const refreshBanks = async () => {
  try {
    await loadBanks()
  } catch (err) {
    showError(err)
  }
}

const setDefault = async (id: string) => {
  settingDefault.value = true
  try {
    await tenantService.updateBankAccount(id, { is_default_for_invoice: true })
    await refreshBanks()
  } catch (err) {
    showError(err)
  } finally {
    settingDefault.value = false
  }
}

const removeBank = async (id: string) => {
  try {
    await tenantService.deleteBankAccount(id)
    message.success('Bank account deleted')
    await refreshBanks()
  } catch (err) {
    showError(err)
  }
}

// --- checklist ---
const checklist = computed(() => [
  { label: 'Seller GSTIN is set', done: !!savedPii.value.gstin },
  { label: 'Seller state is set', done: !!savedPii.value.state },
  { label: 'Invoice prefix is set', done: !!savedConfig.value.invoice_prefix },
  { label: 'A default bank account exists', done: banks.value.some(b => b.is_default_for_invoice) },
])
const manualChecks = [
  { label: 'Check every facility in use has a state', to: '/facilities' },
  { label: 'Check client billing contacts have a billing state', to: '/companies' },
  ...(useInvoicePermissions().can('tax', 'view')
    ? [{ label: 'Check each category in use has a tax setting', to: '/invoices/tax-settings' }] : []),
]

onMounted(load)
</script>

<template>
  <a-card data-testid="door-system-card">
    <template #title>
      <div class="flex justify-between items-center gap-2">
        <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">Door system</span>
        <NuxtLink :to="`/companies/doors?company_id=${companyId}`" class="text-sm font-normal">View doors</NuxtLink>
      </div>
    </template>

    <div v-if="loading && !loaded" class="flex justify-center py-6"><a-spin /></div>
    <a-alert v-else-if="loadError" type="error" show-icon :message="loadError">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>

    <a-spin v-else :spinning="loading">
      <!-- Company default -->
      <section data-testid="door-default">
        <div class="flex flex-wrap justify-between items-center gap-2 mb-1">
          <span class="font-medium text-gray-900 dark:text-gray-100">Company default</span>
          <a-tag v-if="defaultCredential" :color="statusOf(defaultCredential).color" class="m-0!" data-testid="door-status">
            {{ statusOf(defaultCredential).label }}</a-tag>
        </div>
        <template v-if="defaultCredential">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <span class="text-sm text-gray-600 dark:text-gray-300">
              Client ID {{ defaultCredential.masked_client_id }} · Secret {{ defaultCredential.client_secret_set ? 'Saved' : 'Not saved' }}</span>
            <a-space wrap>
              <a-button v-if="perms.saveCredential(true)" size="small" data-testid="door-edit" @click="openForm(null)">Edit</a-button>
              <a-button v-if="perms.test" size="small" :loading="testingKey === DEFAULT" data-testid="door-test" @click="test(null)">
                Test connection</a-button>
            </a-space>
          </div>
          <p class="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-0">Used by every facility below without its own credential.</p>
        </template>
        <div v-else class="flex flex-wrap justify-between items-center gap-2" data-testid="door-not-connected">
          <span class="text-sm text-gray-500 dark:text-gray-400">No company default</span>
          <a-button v-if="perms.saveCredential(false)" type="primary" size="small" data-testid="door-connect" @click="openForm(null)">
            Connect</a-button>
        </div>
      </section>

      <!-- Facilities -->
      <section class="mt-5">
        <p class="text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">Facilities</p>
        <p v-if="!facilities.length" class="text-sm text-gray-500 dark:text-gray-400 mb-0">No facilities are mapped to this company yet.</p>
        <div v-for="f in facilities" :key="f.facility_id" :data-testid="`door-facility-${f.facility_id}`"
          class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 border-t border-gray-100 dark:border-gray-800">
          <div class="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <span class="font-medium text-gray-900 dark:text-gray-100">{{ f.facility_name }}</span>
            <span class="text-sm text-gray-500 dark:text-gray-400" data-testid="door-facility-uses">{{ usesText(f) }}</span>
            <a-tag v-if="f.credential" :color="statusOf(f.credential).color" class="m-0!">{{ statusOf(f.credential).label }}</a-tag>
          </div>
          <a-tag :color="f.ready ? 'green' : 'red'" class="m-0!" data-testid="door-facility-ready">{{ f.ready ? 'Ready' : 'Not ready' }}</a-tag>
          <NuxtLink :to="`/companies/doors?company_id=${companyId}&facility_id=${f.facility_id}`" class="text-sm whitespace-nowrap">
            {{ f.active_door_count }} {{ f.active_door_count === 1 ? 'door' : 'doors' }}</NuxtLink>
          <a-space wrap>
            <template v-if="f.credential">
              <a-button v-if="perms.saveCredential(true)" size="small" data-testid="facility-edit" @click="openForm(f)">Edit</a-button>
              <a-button v-if="perms.test" size="small" :loading="testingKey === f.facility_id" data-testid="facility-test" @click="test(f)">
                Test</a-button>
              <a-button v-if="perms.delete" size="small" danger :loading="removingKey === f.facility_id" data-testid="facility-remove"
                @click="remove(f)">Remove</a-button>
            </template>
            <a-button v-else-if="perms.saveCredential(false)" size="small" data-testid="facility-add" @click="openForm(f)">
              {{ f.uses === 'company_default' ? 'Use own credential' : 'Add credential' }}</a-button>
          </a-space>
        </div>
      </section>
    </a-spin>

    <a-modal v-model:open="formOpen" :title="formTitle" ok-text="Save" :confirm-loading="saving" :mask-closable="!saving"
      destroy-on-close @ok="submit" @cancel="form.client_secret = ''">
      <p v-if="formFacility" class="text-sm text-gray-500 dark:text-gray-400">
        Doors in {{ formFacility.facility_name }} will use this instead of the company default.</p>
      <a-alert v-if="formError" type="error" show-icon :message="formError" class="mb-4!" />
      <a-form layout="vertical" class="mt-2" autocomplete="off">
        <a-form-item label="Client ID" :required="!existing" v-bind="fieldState('client_id')">
          <a-input v-model:value="form.client_id" data-testid="door-client-id" autocomplete="off"
            :placeholder="existing ? `Leave blank to keep ${existing.masked_client_id}` : 'Given by Spintly'" />
        </a-form-item>
        <a-form-item label="Client secret" :required="!existing" v-bind="fieldState('client_secret')">
          <a-input-password v-model:value="form.client_secret" data-testid="door-client-secret" autocomplete="new-password"
            :placeholder="existing ? 'Leave blank to keep the current secret' : 'Given by Spintly'" />
        </a-form-item>
        <a-form-item label="On" v-bind="fieldState('is_active')">
          <a-switch v-model:checked="form.is_active" data-testid="door-active" />
        </a-form-item>
        <a-collapse v-if="existing" ghost>
          <a-collapse-panel key="advanced" header="Advanced">
            <a-form-item label="API base URL" v-bind="fieldState('api_base_url')" extra="Blank uses the default Spintly URL">
              <a-input v-model:value="form.api_base_url" />
            </a-form-item>
            <a-form-item label="Token URL" v-bind="fieldState('token_url')" extra="Blank uses the default Spintly URL">
              <a-input v-model:value="form.token_url" />
            </a-form-item>
          </a-collapse-panel>
        </a-collapse>
      </a-form>
    </a-modal>
  </a-card>
</template>

<script setup lang="ts">
import { Modal, message } from 'ant-design-vue'
import {
  buildCredentialPayload, doorPermissions, toDoorError, useDoorAccessService,
  type CredentialForm, type DoorCredential, type FacilityDoorCredential,
} from '../../composables/doorAccessService'
import { useAuthStore } from '../../stores/auth'

const props = defineProps<{ companyId: string; companyName: string }>()
const { getDoorCredentials, saveDoorCredential, testDoorCredential, deleteFacilityDoorCredential } = useDoorAccessService()
const { formatDisplayDate } = useDate()
const authStore = useAuthStore()
const perms = computed(() => doorPermissions(authStore.permissions))

const DEFAULT = '__default__'
// The card's codes that mean "what you see is stale": show the message and reload
const STALE = ['FACILITY_NOT_MAPPED', 'CREDENTIAL_NOT_FOUND']

const defaultCredential = ref<DoorCredential | null>(null)
const facilities = ref<FacilityDoorCredential[]>([])
const loading = ref(false)
const loaded = ref(false)
const loadError = ref('')
const testingKey = ref('')
const removingKey = ref('')

// The form edits the company default (formFacility null) or one facility's own credential
const formOpen = ref(false)
const formFacility = ref<FacilityDoorCredential | null>(null)
const saving = ref(false)
const formError = ref('')
const fieldErrors = ref<Record<string, string>>({})
const emptyForm = (): CredentialForm => ({ client_id: '', client_secret: '', is_active: true, api_base_url: '', token_url: '' })
const form = reactive<CredentialForm>(emptyForm())

const existing = computed(() => (formFacility.value ? formFacility.value.credential : defaultCredential.value))
const formTitle = computed(() =>
  formFacility.value ? `Door credential for ${formFacility.value.facility_name}` : 'Company default credential')

const statusOf = (c: DoorCredential) => {
  if (!c.is_active) return { color: 'default', label: 'Off' }
  if (!c.last_verified_at) return { color: 'orange', label: 'Not verified' }
  return { color: 'green', label: `Verified on ${formatDisplayDate(c.last_verified_at)}` }
}
const usesText = (f: FacilityDoorCredential) =>
  f.uses === 'facility' ? (f.credential?.masked_client_id ?? '') : f.uses === 'company_default' ? 'Company default' : 'No credential'

const fieldState = (field: string) =>
  fieldErrors.value[field] ? { validateStatus: 'error' as const, help: fieldErrors.value[field] } : {}

/** One call loads the whole card; it runs again after every save, test or remove. */
const load = async () => {
  loading.value = true
  loadError.value = ''
  try {
    const data = await getDoorCredentials(props.companyId)
    defaultCredential.value = data.default
    facilities.value = data.facilities
    loaded.value = true
  } catch (err) {
    loadError.value = toDoorError(err).message
  } finally {
    loading.value = false
  }
}

const openForm = (facility: FacilityDoorCredential | null) => {
  formFacility.value = facility
  const c = existing.value
  // Never prefilled with a secret or the real client ID: the API doesn't return them
  Object.assign(form, emptyForm(), c ? { is_active: c.is_active, api_base_url: c.api_base_url || '', token_url: c.token_url || '' } : {})
  formError.value = ''
  fieldErrors.value = {}
  formOpen.value = true
}

const confirm = (title: string, content: string, okText: string, danger = false) =>
  new Promise<boolean>(resolve => Modal.confirm({
    title, content, okText, okButtonProps: danger ? { danger: true } : undefined,
    onOk: () => resolve(true), onCancel: () => resolve(false),
  }))

const submit = async () => {
  const facility = formFacility.value
  const current = existing.value
  const required: Record<string, string> = {}
  if (!current && !form.client_id.trim()) required.client_id = 'Enter the client ID'
  if (!current && !form.client_secret) required.client_secret = 'Enter the client secret'
  if (Object.keys(required).length) {
    fieldErrors.value = required
    return
  }
  const body = buildCredentialPayload(form, current)
  if (current && !Object.keys(body).length) {
    formOpen.value = false
    return
  }
  if (current?.is_active && body.is_active === false) {
    const ok = facility
      ? await confirm(`Turn off the credential for ${facility.facility_name}?`,
          `Employees won't be able to unlock doors in ${facility.facility_name} until you turn this back on. They won't fall back to the company default; remove this credential instead if that's what you want.`,
          'Turn off', true)
      : await confirm('Turn off the company default?',
          `Employees of ${props.companyName} won't be able to unlock doors in facilities that use the company default until you turn this back on.`,
          'Turn off', true)
    if (!ok) return
  }
  saving.value = true
  formError.value = ''
  fieldErrors.value = {}
  try {
    const res = await saveDoorCredential(props.companyId, body, facility?.facility_id ?? null)
    form.client_secret = ''   // don't keep the secret in memory once it has been saved
    formOpen.value = false
    message.success(res.message || 'Door credential saved')
    await load()
    // A new secret clears the verification
    if (body.client_secret && res.data?.is_active && perms.value.test) {
      if (await confirm('Test the connection now?', 'The new secret hasn\'t been verified yet.', 'Test connection')) await test(facility)
    }
  } catch (err) {
    const e = toDoorError(err)
    if (STALE.includes(e.code)) {
      formOpen.value = false
      message.error(e.message)
      await load()
      return
    }
    fieldErrors.value = e.fields
    if (!Object.keys(e.fields).length) formError.value = e.message
  } finally {
    saving.value = false
  }
}

/** Tests only that credential: a facility test never uses the default. */
const test = async (facility: FacilityDoorCredential | null) => {
  testingKey.value = facility?.facility_id ?? DEFAULT
  try {
    const res = await testDoorCredential(props.companyId, facility?.facility_id ?? null)
    message.success(res.message || 'Connection works')
  } catch (err) {
    message.error(toDoorError(err).message)
  } finally {
    testingKey.value = ''
  }
  await load()
}

const remove = async (facility: FacilityDoorCredential) => {
  const ok = await confirm(`Remove the credential for ${facility.facility_name}?`,
    defaultCredential.value?.is_active
      ? `Doors in ${facility.facility_name} will use the company default credential.`
      : `Doors in ${facility.facility_name} won't be able to unlock until you add a credential again.`,
    'Remove', true)
  if (!ok) return
  removingKey.value = facility.facility_id
  try {
    const res = await deleteFacilityDoorCredential(props.companyId, facility.facility_id)
    message.success(res.message || 'Credential removed')
  } catch (err) {
    message.error(toDoorError(err).message)
  } finally {
    removingKey.value = ''
  }
  await load()
}

watch(() => props.companyId, load)
onMounted(load)

defineExpose({ defaultCredential, facilities, form, formFacility, fieldErrors, formError, openForm, submit, test, remove, load })
</script>

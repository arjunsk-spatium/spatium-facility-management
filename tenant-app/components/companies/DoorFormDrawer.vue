<template>
  <a-drawer :open="open" :title="door ? 'Edit door' : 'Add door'" width="min(560px, 100vw)" :mask-closable="!saving"
    destroy-on-close @close="close">
    <a-alert v-if="formError" type="error" show-icon :message="formError" class="mb-4!" data-testid="door-form-error" />
    <a-alert v-if="credentialMissing" type="warning" show-icon class="mb-4!" data-testid="door-credential-missing"
      message="Connect the door system for this facility first">
      <template #description>
        <NuxtLink :to="`/companies/${form.company}`">Open the company page</NuxtLink>
      </template>
    </a-alert>

    <a-form layout="vertical" autocomplete="off">
      <a-form-item label="Company" required v-bind="fieldState('company')">
        <a-input v-if="door" :value="door.company_name" disabled data-testid="door-company-readonly" />
        <a-select v-else v-model:value="form.company" :options="companies" show-search option-filter-prop="label"
          placeholder="Select a company" data-testid="door-company" @change="onCompanyChange" />
      </a-form-item>
      <a-form-item label="Facility" required v-bind="fieldState('facility_id')">
        <a-select v-model:value="form.facility_id" :options="facilityOptions" :loading="facilitiesLoading"
          :disabled="!form.company" placeholder="Facilities mapped to the company" data-testid="door-facility"
          :not-found-content="form.company && !facilitiesLoading ? 'No facility is mapped to this company' : undefined"
          @change="onFacilityChange" />
      </a-form-item>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-x-3">
        <a-form-item label="Tower" v-bind="fieldState('tower_id')">
          <a-select v-model:value="form.tower_id" :options="towers" :loading="towersLoading" allow-clear
            :disabled="!form.facility_id" placeholder="Optional" @change="onTowerChange" />
        </a-form-item>
        <a-form-item label="Floor" v-bind="fieldState('floor_id')">
          <a-select v-model:value="form.floor_id" :options="floors" :loading="floorsLoading" allow-clear
            :disabled="!form.tower_id" placeholder="Optional" @change="onFloorChange" />
        </a-form-item>
        <a-form-item label="Wing" v-bind="fieldState('wing_id')">
          <a-select v-model:value="form.wing_id" :options="wings" :loading="wingsLoading" allow-clear
            :disabled="!form.floor_id" placeholder="Optional" />
        </a-form-item>
      </div>
      <a-form-item label="Door name" required v-bind="fieldState('name')">
        <a-input v-model:value="form.name" :maxlength="120" placeholder="Main entrance" data-testid="door-name" />
      </a-form-item>
      <a-form-item label="Spintly organisation ID" required extra="Given by Spintly" v-bind="fieldState('organization_id')">
        <a-input v-model:value="form.organization_id" data-testid="door-org" />
      </a-form-item>
      <a-form-item label="Spintly access point ID" required extra="Given by Spintly" v-bind="fieldState('access_point_id')">
        <a-input v-model:value="form.access_point_id" data-testid="door-ap" />
      </a-form-item>
      <a-form-item label="Door opening time (seconds)" required extra="How long the door stays open, 1–60"
        v-bind="fieldState('door_opening_timeout')">
        <a-input-number v-model:value="form.door_opening_timeout" :min="1" :max="60" :precision="0" class="w-32!" />
      </a-form-item>
    </a-form>

    <template #footer>
      <div class="flex justify-end gap-2">
        <a-button :disabled="saving" @click="close">Cancel</a-button>
        <a-button type="primary" :loading="saving" :disabled="credentialMissing || checkingCredential" data-testid="door-save"
          @click="submit">{{ door ? 'Save' : 'Add door' }}</a-button>
      </div>
    </template>
  </a-drawer>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue'
import { useCompanyService } from '../../composables/companyService'
import { useFacilityService } from '../../composables/facilityService'
import {
  changedDoorFields, toDoorError, useDoorAccessService, type CompanyDoor, type CompanyDoorInput,
} from '../../composables/doorAccessService'

type Option = { value: string; label: string }
const FORM_FIELDS = ['company', 'facility_id', 'tower_id', 'floor_id', 'wing_id', 'name', 'organization_id', 'access_point_id', 'door_opening_timeout']

const props = defineProps<{ open: boolean; door: CompanyDoor | null; companies: Option[]; defaultCompanyId?: string }>()
const emit = defineEmits<{ 'update:open': [boolean]; saved: [CompanyDoor]; gone: [] }>()

const { createDoor, updateDoor, getDoorCredentials } = useDoorAccessService()
const { getCompanyFacilities } = useCompanyService()
const facilityService = useFacilityService()

interface DoorForm {
  company?: string; facility_id?: string; tower_id?: string; floor_id?: string; wing_id?: string
  name: string; organization_id: string; access_point_id: string; door_opening_timeout: number
}
const blank = (): DoorForm => ({ name: '', organization_id: '', access_point_id: '', door_opening_timeout: 5 })
const form = reactive<DoorForm>(blank())

const facilityOptions = ref<Option[]>([])
const towers = ref<Option[]>([])
const floors = ref<Option[]>([])
const wings = ref<Option[]>([])
const facilitiesLoading = ref(false)
const towersLoading = ref(false)
const floorsLoading = ref(false)
const wingsLoading = ref(false)
const saving = ref(false)
const formError = ref('')
const fieldErrors = ref<Record<string, string>>({})
// facility_id → ready, from door-credentials/ for the chosen company
const readiness = ref<Record<string, boolean>>({})
const checkingCredential = ref(false)
// Set when the backend answers CREDENTIAL_NOT_CONFIGURED on save
const backendMissing = ref(false)
/**
 * The picked facility has no active credential of its own and no active company default.
 * Checked for a new door, and when an existing door is moved to another facility; unknown facilities are left to the backend.
 */
const credentialMissing = computed(() => {
  if (backendMissing.value) return true
  const f = form.facility_id
  if (!f || (props.door && f === props.door.facility_id)) return false
  return readiness.value[f] === false
})

const fieldState = (field: string) =>
  fieldErrors.value[field] ? { validateStatus: 'error' as const, help: fieldErrors.value[field] } : {}

const load = async <T>(flag: Ref<boolean>, fn: () => Promise<T[]>, map: (x: T) => Option): Promise<Option[]> => {
  flag.value = true
  try {
    return (await fn()).map(map)
  } catch {
    return []
  } finally {
    flag.value = false
  }
}

// Only the facilities mapped to the company (one per facility, whatever tower/floor it is mapped on)
const loadFacilities = async (companyId: string) => {
  facilityOptions.value = []
  const rows = await load(facilitiesLoading, () => getCompanyFacilities(companyId),
    m => ({ value: m.facility_id, label: m.facility_name || 'Facility' }))
  facilityOptions.value = [...new Map(rows.map(r => [r.value, r])).values()]
}
const loadTowers = async (facilityId: string) => {
  towers.value = await load(towersLoading, () => facilityService.getTowers(facilityId), t => ({ value: t.id, label: t.name }))
}
const loadFloors = async (towerId: string) => {
  floors.value = await load(floorsLoading, () => facilityService.getFloors(towerId), f => ({ value: f.id, label: f.name }))
}
const loadWings = async (floorId: string) => {
  wings.value = await load(wingsLoading, () => facilityService.getWings(floorId), w => ({ value: w.id, label: w.name }))
}

/** Which of the company's facilities are ready; otherwise the backend would answer CREDENTIAL_NOT_CONFIGURED. */
const checkCredential = async (companyId: string) => {
  checkingCredential.value = true
  readiness.value = {}
  try {
    const { facilities } = await getDoorCredentials(companyId)
    readiness.value = Object.fromEntries(facilities.map(f => [f.facility_id, f.ready]))
  } catch {
    readiness.value = {}   // let the backend decide on save
  } finally {
    checkingCredential.value = false
  }
}

const onCompanyChange = (companyId: string) => {
  backendMissing.value = false
  Object.assign(form, { facility_id: undefined, tower_id: undefined, floor_id: undefined, wing_id: undefined })
  towers.value = floors.value = wings.value = []
  void loadFacilities(companyId)
  void checkCredential(companyId)
}
const onFacilityChange = (facilityId: string) => {
  backendMissing.value = false
  Object.assign(form, { tower_id: undefined, floor_id: undefined, wing_id: undefined })
  floors.value = wings.value = []
  void loadTowers(facilityId)
}
const onTowerChange = (towerId?: string) => {
  Object.assign(form, { floor_id: undefined, wing_id: undefined })
  wings.value = []
  floors.value = []
  if (towerId) void loadFloors(towerId)
}
const onFloorChange = (floorId?: string) => {
  form.wing_id = undefined
  wings.value = []
  if (floorId) void loadWings(floorId)
}

const reset = () => {
  formError.value = ''
  fieldErrors.value = {}
  backendMissing.value = false
  readiness.value = {}
  towers.value = floors.value = wings.value = facilityOptions.value = []
  const d = props.door
  Object.assign(form, blank(), d
    ? {
        company: d.company, facility_id: d.facility_id, tower_id: d.tower_id ?? undefined, floor_id: d.floor_id ?? undefined,
        wing_id: d.wing_id ?? undefined, name: d.name, organization_id: d.organization_id, access_point_id: d.access_point_id,
        door_opening_timeout: d.door_opening_timeout,
      }
    : { company: props.defaultCompanyId || undefined, facility_id: undefined, tower_id: undefined, floor_id: undefined, wing_id: undefined })
  if (form.company) {
    void loadFacilities(form.company)
    void checkCredential(form.company)
  }
  if (d?.facility_id) void loadTowers(d.facility_id)
  if (d?.tower_id) void loadFloors(d.tower_id)
  if (d?.floor_id) void loadWings(d.floor_id)
}
watch(() => props.open, open => { if (open) reset() }, { immediate: true })

const close = () => {
  if (!saving.value) emit('update:open', false)
}

const validate = () => {
  const e: Record<string, string> = {}
  if (!form.company) e.company = 'Select a company'
  if (!form.facility_id) e.facility_id = 'Select a facility'
  if (!form.name.trim()) e.name = 'Enter a name'
  if (!form.organization_id.trim()) e.organization_id = 'Enter the Spintly organisation ID'
  if (!form.access_point_id.trim()) e.access_point_id = 'Enter the Spintly access point ID'
  const t = form.door_opening_timeout
  if (!Number.isInteger(t) || t < 1 || t > 60) e.door_opening_timeout = 'Between 1 and 60 seconds'
  fieldErrors.value = e
  return !Object.keys(e).length
}

const submit = async () => {
  formError.value = ''
  if (!validate()) return
  const values: CompanyDoorInput = {
    facility_id: form.facility_id, tower_id: form.tower_id ?? null, floor_id: form.floor_id ?? null, wing_id: form.wing_id ?? null,
    name: form.name.trim(), organization_id: form.organization_id.trim(), access_point_id: form.access_point_id.trim(),
    door_opening_timeout: form.door_opening_timeout,
  }
  saving.value = true
  try {
    let res
    if (props.door) {
      const body = changedDoorFields(props.door, values)
      if (!Object.keys(body).length) {
        emit('update:open', false)
        return
      }
      res = await updateDoor(props.door.id, body)
    } else {
      // Optional location parts are left out rather than sent empty
      const body = Object.fromEntries(Object.entries({ company: form.company, ...values }).filter(([, v]) => v != null))
      res = await createDoor(body)
    }
    message.success(res.message || (props.door ? 'Door saved' : 'Door added'))
    emit('saved', res.data)
    emit('update:open', false)
  } catch (err) {
    const e = toDoorError(err)
    if (e.code === 'DOOR_NOT_FOUND') {
      message.error(e.message)
      emit('gone')
      emit('update:open', false)
      return
    }
    fieldErrors.value = e.fields
    if (e.code === 'CREDENTIAL_NOT_CONFIGURED') backendMissing.value = true
    // Show the message at the top unless every error already sits on a field of this form
    const onForm = Object.keys(e.fields).filter(f => FORM_FIELDS.includes(f))
    if (!onForm.length || onForm.length < Object.keys(e.fields).length) formError.value = e.message
  } finally {
    saving.value = false
  }
}

defineExpose({ form, fieldErrors, formError, credentialMissing, submit, onCompanyChange, onFacilityChange, onTowerChange })
</script>

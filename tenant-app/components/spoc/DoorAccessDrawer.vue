<template>
  <a-drawer :open="open" :title="door ? `Manage access · ${door.name}` : 'Manage access'" width="min(720px, 100vw)"
    destroy-on-close @close="emit('update:open', false)">
    <a-alert v-if="error" type="error" show-icon :message="error" class="mb-4!" data-testid="access-error" />

    <section class="mb-6">
      <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3">Give access</h3>
      <a-form layout="vertical">
        <a-form-item label="Employees" v-bind="fieldState('user_ids')">
          <a-select v-model:value="selected" mode="multiple" :options="employeeOptions" :loading="employeesLoading"
            show-search option-filter-prop="label" placeholder="Active employees with the Hub app" data-testid="access-employees"
            :not-found-content="employeesLoading ? undefined : 'No other employees can be given access'">
            <template #tagRender="{ value, label, closable, onClose }">
              <a-tag :color="failedIds.includes(value) ? 'red' : undefined" :closable="closable" class="me-1!" @close="onClose">
                {{ label }}</a-tag>
            </template>
          </a-select>
        </a-form-item>
        <a-form-item label="Until" extra="Optional. Leave empty for no end date." v-bind="fieldState('valid_until')">
          <a-date-picker v-model:value="validUntil" show-time format="DD MMM YYYY, hh:mm A" :disabled-date="isPast"
            class="w-full sm:w-72" placeholder="No end date" data-testid="access-until" />
        </a-form-item>
        <a-button type="primary" :loading="granting" :disabled="!selected.length" data-testid="access-grant" @click="grant">
          Give access</a-button>
      </a-form>
    </section>

    <section>
      <div class="flex flex-wrap justify-between items-center gap-2 mb-3">
        <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100 mb-0">Who has access</h3>
        <a-button danger :disabled="!toRemove.length" :loading="revoking" data-testid="access-revoke" @click="revoke">
          Remove access{{ toRemove.length ? ` (${toRemove.length})` : '' }}</a-button>
      </div>
      <a-table :columns="columns" :data-source="access" row-key="user_id" size="small" :loading="accessLoading"
        :pagination="{ pageSize: 20, hideOnSinglePage: true }" :scroll="{ x: 'max-content' }"
        :row-selection="{ selectedRowKeys: toRemove, onChange: (keys: any[]) => (toRemove = keys) }"
        :locale="{ emptyText: 'Nobody has access yet' }">
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'employee'">{{ record.user_name || '—' }}</template>
          <template v-else-if="column.key === 'until'">{{ record.valid_until ? formatDisplayDateTime(record.valid_until) : 'No end date' }}</template>
          <template v-else-if="column.key === 'granted'">{{ formatDisplayDate(record.granted_at) }}</template>
          <template v-else-if="column.key === 'by'">{{ record.granted_by_name || '—' }}</template>
        </template>
      </a-table>
    </section>
  </a-drawer>
</template>

<script setup lang="ts">
import dayjs, { type Dayjs } from 'dayjs'
import { Modal, message } from 'ant-design-vue'
import { useSpocStore, type SpocEmployee } from '../../stores/spoc'
import {
  MAX_GRANT, canHaveDoorAccess, toDoorError, useDoorAccessService, type ClientDoor, type DoorAccessEntry,
} from '../../composables/doorAccessService'

const props = defineProps<{ open: boolean; door: ClientDoor | null }>()
// changed: counts moved; gone: the door was turned off or deleted; stop: the account has no company
const emit = defineEmits<{ 'update:open': [boolean]; changed: []; gone: []; stop: [string] }>()

const { listDoorAccess, grantDoorAccess, revokeDoorAccess } = useDoorAccessService()
const { formatDisplayDate, formatDisplayDateTime } = useDate()
const spocStore = useSpocStore()

const columns = [
  { title: 'Employee', key: 'employee' }, { title: 'Until', key: 'until' },
  { title: 'Given on', key: 'granted' }, { title: 'Given by', key: 'by' },
]

const access = ref<DoorAccessEntry[]>([])
const accessLoading = ref(false)
const employees = ref<SpocEmployee[]>([])
const employeesLoading = ref(false)
const selected = ref<string[]>([])
const validUntil = ref<Dayjs | null>(null)
const toRemove = ref<string[]>([])
const failedIds = ref<string[]>([])
const granting = ref(false)
const revoking = ref(false)
const error = ref('')
const fieldErrors = ref<Record<string, string>>({})

const fieldState = (field: string) =>
  fieldErrors.value[field] ? { validateStatus: 'error' as const, help: fieldErrors.value[field] } : {}
const isPast = (d: Dayjs) => d.endOf('day').isBefore(dayjs())

// Only active employees with the Hub app who don't have access yet; people the backend refused stay listed (marked)
const employeeOptions = computed(() => {
  const has = new Set(access.value.map(a => a.user_id))
  return employees.value
    .filter(e => (canHaveDoorAccess(e) && !has.has(e.id)) || failedIds.value.includes(e.id))
    .map(e => ({ value: e.id, label: e.name || e.email }))
})

const loadAccess = async () => {
  if (!props.door) return
  accessLoading.value = true
  try {
    access.value = await listDoorAccess(props.door.id)
  } catch (err) {
    handle(err)
  } finally {
    accessLoading.value = false
  }
}

// The employee list from useSpocStore, every page of it
const loadEmployees = async () => {
  employeesLoading.value = true
  try {
    const all: SpocEmployee[] = []
    for (let page = 1; page <= 20; page++) {
      await spocStore.fetchEmployees({ page, page_size: 100 })
      all.push(...spocStore.employees)
      if (!spocStore.employees.length || all.length >= spocStore.employeeCount) break
    }
    employees.value = all
  } finally {
    employeesLoading.value = false
  }
}

const reset = () => {
  access.value = []
  selected.value = []
  validUntil.value = null
  toRemove.value = []
  failedIds.value = []
  error.value = ''
  fieldErrors.value = {}
}
watch(() => props.open, open => {
  if (!open) return
  reset()
  void loadAccess()
  void loadEmployees()
}, { immediate: true })

/** Decides on `code`; shows `message` as given. Returns true when the drawer must close. */
const handle = (err: unknown): boolean => {
  const e = toDoorError(err)
  if (e.code === 'DOOR_NOT_FOUND') {
    message.error(e.message)
    emit('gone')
    emit('update:open', false)
    return true
  }
  if (e.code === 'MISSING_COMPANY') {
    emit('stop', e.message)
    emit('update:open', false)
    return true
  }
  if (e.code === 'EMPLOYEE_NOT_FOUND') void loadEmployees()
  if (e.code === 'INVALID_EMPLOYEE') {
    failedIds.value = Array.isArray(e.details.user_ids) ? e.details.user_ids.map(String) : []
    fieldErrors.value = { user_ids: e.message }
    return false
  }
  fieldErrors.value = e.fields
  if (!Object.keys(e.fields).length) error.value = e.message
  return false
}

const grant = async () => {
  if (!props.door || !selected.value.length) return
  error.value = ''
  fieldErrors.value = {}
  failedIds.value = []
  if (selected.value.length > MAX_GRANT) {
    fieldErrors.value = { user_ids: `Give access to at most ${MAX_GRANT} people at a time.` }
    return
  }
  if (validUntil.value && !validUntil.value.isAfter(dayjs())) {
    fieldErrors.value = { valid_until: 'Must be in the future.' }
    return
  }
  granting.value = true
  try {
    const res = await grantDoorAccess(props.door.id, selected.value, validUntil.value ? validUntil.value.toISOString() : null)
    const n = res.data?.granted?.length ?? 0
    message.success(`Access given to ${n} employee(s)`)
    selected.value = []
    validUntil.value = null
    await loadAccess()
    emit('changed')
  } catch (err) {
    handle(err)
  } finally {
    granting.value = false
  }
}

const revoke = async () => {
  if (!props.door || !toRemove.value.length) return
  const n = toRemove.value.length
  const ok = await new Promise<boolean>(resolve => Modal.confirm({
    title: `Remove access to ${props.door!.name} for ${n} employee${n === 1 ? '' : 's'}?`,
    okText: 'Remove access', okButtonProps: { danger: true }, onOk: () => resolve(true), onCancel: () => resolve(false),
  }))
  if (!ok) return
  error.value = ''
  revoking.value = true
  try {
    const res = await revokeDoorAccess(props.door.id, toRemove.value)
    message.success(res.message || `Access removed for ${res.data?.revoked ?? n} employee(s)`)
    toRemove.value = []
    await loadAccess()
    emit('changed')
  } catch (err) {
    handle(err)
  } finally {
    revoking.value = false
  }
}

defineExpose({ access, employees, employeeOptions, selected, validUntil, toRemove, failedIds, fieldErrors, error, grant, revoke })
</script>

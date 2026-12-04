<template>
  <a-modal :open="open" :title="`Doors for ${employee?.name || 'employee'}`" ok-text="Save" :confirm-loading="saving"
    :ok-button-props="{ disabled: loading || !!loadError, 'data-testid': 'employee-doors-save' }" :mask-closable="!saving"
    centered destroy-on-close @ok="save" @cancel="emit('update:open', false)">
    <div v-if="loading" class="flex justify-center py-8"><a-spin /></div>
    <a-alert v-else-if="loadError" type="error" show-icon :message="loadError">
      <template #action><a-button size="small" @click="load">Retry</a-button></template>
    </a-alert>
    <template v-else>
      <a-alert v-if="!eligible" type="info" show-icon class="mb-4!" data-testid="employee-doors-hint"
        message="Turn on the Hub app for this employee to give door access" />
      <a-alert v-if="error" type="error" show-icon :message="error" class="mb-4!" data-testid="employee-doors-error" />
      <p v-if="!doors.length" class="text-gray-500 dark:text-gray-400 mb-0">No doors yet. Your facility admin adds doors for your company.</p>
      <div v-for="group in groups" :key="group.facility" class="mb-4 last:mb-0">
        <p class="text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">{{ group.facility }}</p>
        <div class="flex flex-col gap-2">
          <div v-for="d in group.doors" :key="d.id" class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a-checkbox :checked="ticked.has(d.id)" :disabled="saving || (!eligible && !ticked.has(d.id))"
              :data-testid="`door-${d.id}`" @change="(e: any) => toggle(d.id, e.target.checked)">
              {{ d.name }}
            </a-checkbox>
            <span v-if="ticked.has(d.id) && current.get(d.id)?.valid_until" class="text-xs text-gray-500 dark:text-gray-400">
              until {{ formatDisplayDateTime(current.get(d.id)!.valid_until) }}</span>
          </div>
        </div>
      </div>
    </template>
  </a-modal>
</template>

<script setup lang="ts">
import { message } from 'ant-design-vue'
import type { SpocEmployee } from '../../stores/spoc'
import {
  canHaveDoorAccess, toDoorError, useDoorAccessService, type ClientDoor, type EmployeeDoor,
} from '../../composables/doorAccessService'

const props = defineProps<{ open: boolean; employee: SpocEmployee | null }>()
// gone: the employee no longer exists, refresh the employee list
const emit = defineEmits<{ 'update:open': [boolean]; saved: []; gone: [] }>()

const { listClientDoors, getEmployeeDoors, setEmployeeDoors } = useDoorAccessService()
const { formatDisplayDateTime } = useDate()

const doors = ref<ClientDoor[]>([])
const current = ref(new Map<string, EmployeeDoor>())
const ticked = ref(new Set<string>())
const loading = ref(false)
const loadError = ref('')
const saving = ref(false)
const error = ref('')

// Only active employees with the Hub app can be given doors; removing doors works for anyone
const eligible = computed(() => !!props.employee && canHaveDoorAccess(props.employee))

const groups = computed(() => {
  const byFacility = new Map<string, ClientDoor[]>()
  for (const d of doors.value) {
    const key = d.facility_name || 'Other'
    byFacility.set(key, [...(byFacility.get(key) ?? []), d])
  }
  return [...byFacility].map(([facility, list]) => ({ facility, doors: list }))
})

const load = async () => {
  if (!props.employee) return
  loading.value = true
  loadError.value = ''
  error.value = ''
  try {
    const [all, mine] = await Promise.all([listClientDoors(), getEmployeeDoors(props.employee.id)])
    doors.value = all
    current.value = new Map(mine.map(d => [d.door_id, d]))
    // Only doors that are still listed can be ticked
    ticked.value = new Set(mine.map(d => d.door_id).filter(id => all.some(d => d.id === id)))
  } catch (err) {
    const e = toDoorError(err)
    if (e.code === 'EMPLOYEE_NOT_FOUND') {
      message.error(e.message)
      emit('gone')
      emit('update:open', false)
    } else loadError.value = e.message
  } finally {
    loading.value = false
  }
}
watch(() => props.open, open => { if (open) void load() }, { immediate: true })

const toggle = (id: string, on: boolean) => {
  const next = new Set(ticked.value)
  if (on) next.add(id)
  else next.delete(id)
  ticked.value = next
}

const save = async () => {
  if (!props.employee) return
  saving.value = true
  error.value = ''
  try {
    // Replaces the set: unticked doors are removed, new ones added with no end date, kept ones keep theirs
    await setEmployeeDoors(props.employee.id, [...ticked.value])
    message.success('Doors updated')
    emit('saved')
    emit('update:open', false)
  } catch (err) {
    const e = toDoorError(err)
    if (e.code === 'EMPLOYEE_NOT_FOUND') {
      message.error(e.message)
      emit('gone')
      emit('update:open', false)
    } else if (e.code === 'DOOR_NOT_FOUND') {
      await load()   // the door was turned off or deleted: show the current list
      error.value = e.message
    } else error.value = e.message
  } finally {
    saving.value = false
  }
}

defineExpose({ doors, ticked, groups, eligible, error, toggle, save, load })
</script>

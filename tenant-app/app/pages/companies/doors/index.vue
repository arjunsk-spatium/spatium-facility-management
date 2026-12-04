<template>
  <div class="space-y-6">
    <div class="flex flex-wrap justify-between items-center gap-3">
      <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-0">Door Access</h1>
      <a-button v-if="perms.create && tab === 'doors'" type="primary" data-testid="add-door" @click="openCreate">
        <template #icon><PlusOutlined /></template>
        Add door
      </a-button>
    </div>

    <a-tabs v-model:active-key="tab">
      <a-tab-pane key="doors" tab="Doors">
        <div class="flex flex-col gap-4">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <a-select v-model:value="filters.company_id" :options="companyOptions" allow-clear show-search
              option-filter-prop="label" placeholder="All companies" data-testid="filter-company" @change="reload" />
            <a-select v-model:value="filters.facility_id" :options="facilityOptions" allow-clear show-search
              option-filter-prop="label" placeholder="All facilities" data-testid="filter-facility" @change="reload" />
            <a-select v-model:value="filters.status" :options="STATUSES" data-testid="filter-status" @change="reload" />
          </div>

          <a-alert v-if="error" type="error" show-icon :message="error">
            <template #action><a-button size="small" @click="load">Retry</a-button></template>
          </a-alert>

          <ResponsiveDataView :columns="columns" :data="doors" :loading="loading" row-key="id" :pagination="pagination">
            <template #bodyCell="{ column, record }">
              <span v-if="column.key === 'name'" class="font-medium text-gray-900 dark:text-gray-100">{{ record.name }}</span>
              <NuxtLink v-else-if="column.key === 'company'" :to="`/companies/${record.company}`"
                class="text-primary-600 hover:text-primary-700 dark:text-primary-400">{{ record.company_name }}</NuxtLink>
              <template v-else-if="column.key === 'location'">{{ doorLocation(record) || '—' }}</template>
              <template v-else-if="column.key === 'people'">{{ record.active_access_count }}</template>
              <a-tag v-else-if="column.key === 'status'" :color="record.is_active ? 'green' : 'default'" class="m-0!">
                {{ record.is_active ? 'Active' : 'Off' }}</a-tag>
              <a-space v-else-if="column.key === 'actions'" :size="0">
                <a-button v-if="perms.update" type="link" size="small" data-testid="edit-door" @click="openEdit(record)">Edit</a-button>
                <a-button v-if="perms.update" type="link" size="small" :loading="busyId === record.id" data-testid="toggle-door"
                  @click="toggle(record)">{{ record.is_active ? 'Turn off' : 'Turn on' }}</a-button>
                <a-button v-if="perms.delete" type="link" size="small" danger data-testid="delete-door" @click="remove(record)">Delete</a-button>
              </a-space>
            </template>

            <template #mobileCard="{ record }">
              <a-card size="small" class="mb-3">
                <div class="flex justify-between items-start gap-2">
                  <div>
                    <div class="font-semibold text-gray-900 dark:text-gray-100">{{ record.name }}</div>
                    <NuxtLink :to="`/companies/${record.company}`" class="text-sm text-primary-600 dark:text-primary-400">
                      {{ record.company_name }}</NuxtLink>
                  </div>
                  <a-tag :color="record.is_active ? 'green' : 'default'" class="m-0!">{{ record.is_active ? 'Active' : 'Off' }}</a-tag>
                </div>
                <div class="grid grid-cols-1 gap-1 text-sm mt-2">
                  <div><span class="text-neutral-500 dark:text-neutral-400">Location:</span> {{ doorLocation(record) || '—' }}</div>
                  <div><span class="text-neutral-500 dark:text-neutral-400">People with access:</span> {{ record.active_access_count }}</div>
                </div>
                <div v-if="perms.update || perms.delete"
                  class="flex justify-end gap-2 mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-700">
                  <a-button v-if="perms.update" size="small" @click="openEdit(record)">Edit</a-button>
                  <a-button v-if="perms.update" size="small" :loading="busyId === record.id" @click="toggle(record)">
                    {{ record.is_active ? 'Turn off' : 'Turn on' }}</a-button>
                  <a-button v-if="perms.delete" size="small" danger @click="remove(record)">Delete</a-button>
                </div>
              </a-card>
            </template>
          </ResponsiveDataView>
        </div>
      </a-tab-pane>

      <a-tab-pane key="log" tab="Unlock log">
        <DoorUnlockLog v-if="tab === 'log' || logOpened" :companies="companyOptions" :company-id="filters.company_id" />
      </a-tab-pane>
    </a-tabs>

    <DoorFormDrawer v-model:open="drawerOpen" :door="editing" :companies="companyOptions"
      :default-company-id="filters.company_id" @saved="load" @gone="load" />
  </div>
</template>

<script setup lang="ts">
import { Modal, message } from 'ant-design-vue'
import { PlusOutlined } from '@ant-design/icons-vue'
import ResponsiveDataView from '../../../../components/ResponsiveDataView.vue'
import DoorFormDrawer from '../../../../components/companies/DoorFormDrawer.vue'
import DoorUnlockLog from '../../../../components/companies/DoorUnlockLog.vue'
import { useCompanyService } from '../../../../composables/companyService'
import { useFacilityService } from '../../../../composables/facilityService'
import {
  doorLocation, doorPermissions, toDoorError, useDoorAccessService, type CompanyDoor,
} from '../../../../composables/doorAccessService'
import { useAuthStore } from '../../../../stores/auth'

definePageMeta({ middleware: 'auth' })

type Option = { value: string; label: string }
const STATUSES = [{ value: 'all', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'off', label: 'Off' }]
const columns = [
  { title: 'Door', key: 'name' }, { title: 'Company', key: 'company' }, { title: 'Location', key: 'location' },
  { title: 'People with access', key: 'people', align: 'right' as const }, { title: 'Status', key: 'status' },
  { title: 'Actions', key: 'actions' },
]

const route = useRoute()
const { listDoors, updateDoor, deleteDoor } = useDoorAccessService()
const { getAllCompanies } = useCompanyService()
const facilityService = useFacilityService()
const authStore = useAuthStore()
const perms = computed(() => doorPermissions(authStore.permissions))

const tab = ref<'doors' | 'log'>('doors')
const logOpened = ref(false)
watch(tab, t => { if (t === 'log') logOpened.value = true })

const companyId = typeof route.query.company_id === 'string' ? route.query.company_id : undefined
// The company card's door counts link here with &facility_id=
const facilityId = typeof route.query.facility_id === 'string' ? route.query.facility_id : undefined
const filters = reactive<{ company_id?: string; facility_id?: string; status: 'all' | 'active' | 'off' }>({ company_id: companyId, facility_id: facilityId, status: 'all' })
const companyOptions = ref<Option[]>([])
const facilityOptions = ref<Option[]>([])
const doors = ref<CompanyDoor[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(10)
const loading = ref(false)
const error = ref('')
const busyId = ref('')
const drawerOpen = ref(false)
const editing = ref<CompanyDoor | null>(null)

const pagination = computed(() => ({
  total: total.value, current: page.value, pageSize: pageSize.value, showSizeChanger: true,
  pageSizeOptions: ['10', '20', '50', '100'],
  onChange: (p: number, size: number) => {
    page.value = size !== pageSize.value ? 1 : p
    pageSize.value = size
    void load()
  },
}))

let requestId = 0
const load = async () => {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const data = await listDoors({
      company_id: filters.company_id, facility_id: filters.facility_id,
      is_active: filters.status === 'all' ? undefined : filters.status === 'active',
      page: page.value, page_size: pageSize.value,
    })
    if (id !== requestId) return
    doors.value = data?.results ?? []
    total.value = data?.count ?? 0
  } catch (err) {
    if (id === requestId) error.value = toDoorError(err).message
  } finally {
    if (id === requestId) loading.value = false
  }
}
const reload = () => {
  page.value = 1
  void load()
}

const loadOptions = async () => {
  const [companies, facilities] = await Promise.allSettled([
    getAllCompanies({ page: 1, page_size: 100 }),
    facilityService.getAllFacilities({ page: 1, page_size: 100 }),
  ])
  if (companies.status === 'fulfilled') companyOptions.value = companies.value.companies.map(c => ({ value: c.id, label: c.name }))
  if (facilities.status === 'fulfilled') facilityOptions.value = facilities.value.facilities.map((f: any) => ({ value: f.id, label: f.name }))
}

const openCreate = () => {
  editing.value = null
  drawerOpen.value = true
}
const openEdit = (door: CompanyDoor) => {
  editing.value = door
  drawerOpen.value = true
}

const peopleLose = (door: CompanyDoor) => {
  const n = door.active_access_count
  if (!n) return 'Nobody has access to it right now.'
  return n === 1 ? 'The 1 person who can open it will lose access.' : `The ${n} people who can open it will lose access.`
}
const RESTORE = "Turning it back on won't restore their access; the company's SPOC will have to give it again."

const confirm = (title: string, content: string, okText: string, danger = true) =>
  new Promise<boolean>(resolve => Modal.confirm({
    title, content, okText, okButtonProps: { danger }, onOk: () => resolve(true), onCancel: () => resolve(false),
  }))

const failed = (err: unknown) => {
  const e = toDoorError(err)
  message.error(e.message)
  if (e.code === 'DOOR_NOT_FOUND') void load()
}

const toggle = async (door: CompanyDoor) => {
  const turnOff = door.is_active
  if (turnOff && !(await confirm(`Turn off "${door.name}"?`, `${peopleLose(door)} ${RESTORE}`, 'Turn off'))) return
  busyId.value = door.id
  try {
    const res = await updateDoor(door.id, { is_active: !turnOff })
    message.success(res.message || (turnOff ? 'Door turned off' : 'Door turned on'))
    await load()
  } catch (err) {
    failed(err)
  } finally {
    busyId.value = ''
  }
}

const remove = async (door: CompanyDoor) => {
  if (!(await confirm(`Delete "${door.name}"?`, `${peopleLose(door)} The unlock history is kept.`, 'Delete'))) return
  busyId.value = door.id
  try {
    const res = await deleteDoor(door.id)
    message.success(res.message || 'Door deleted')
    // Step back a page when the last row of this page went
    if (doors.value.length === 1 && page.value > 1) page.value -= 1
    await load()
  } catch (err) {
    failed(err)
  } finally {
    busyId.value = ''
  }
}

onMounted(() => {
  void loadOptions()
  void load()
})

defineExpose({ filters, doors, toggle, remove, openCreate, openEdit, load, reload, peopleLose })
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-row justify-between items-start sm:items-center gap-4">
      <div>
        <h1 class="text-2xl font-bold mb-1 dark:text-white">Doors</h1>
        <p class="text-gray-600 dark:text-gray-400 mb-0">Choose which employees can unlock your company's doors from the Hub app.</p>
      </div>
      <a-button :loading="loading" @click="load">
        <template #icon><ReloadOutlined /></template>
      </a-button>
    </div>

    <a-alert v-if="stopped" type="error" show-icon :message="stopped" data-testid="doors-stopped" />
    <template v-else>
      <a-alert v-if="error" type="error" show-icon :message="error">
        <template #action><a-button size="small" @click="load">Retry</a-button></template>
      </a-alert>

      <div v-if="!loading && !error && !doors.length"
        class="text-center py-12 text-gray-500 dark:text-gray-400" data-testid="doors-empty">
        <KeyOutlined class="text-3xl mb-2" />
        <p class="mb-0">No doors yet. Your facility admin adds doors for your company.</p>
      </div>

      <ResponsiveDataView v-else :columns="columns" :data="doors" :loading="loading" row-key="id"
        :pagination="{ pageSize: 20, hideOnSinglePage: true }">
        <template #bodyCell="{ column, record }">
          <span v-if="column.key === 'name'" class="font-medium text-gray-900 dark:text-white">{{ record.name }}</span>
          <template v-else-if="column.key === 'location'">{{ doorLocation(record) || '—' }}</template>
          <template v-else-if="column.key === 'people'">{{ record.active_access_count }}</template>
          <a-button v-else-if="column.key === 'actions'" size="small" data-testid="manage-access" @click="manage(record)">
            Manage access</a-button>
        </template>

        <template #mobileCard="{ record }">
          <a-card :body-style="{ padding: '16px' }">
            <div class="flex justify-between items-start gap-2">
              <div>
                <p class="font-bold text-base dark:text-white mb-1">{{ record.name }}</p>
                <p class="text-sm text-gray-500 dark:text-gray-400 mb-0">{{ doorLocation(record) || '—' }}</p>
              </div>
              <a-tag class="m-0!">{{ record.active_access_count }} with access</a-tag>
            </div>
            <div class="flex justify-end pt-3 mt-3 border-t border-gray-100 dark:border-gray-800">
              <a-button size="small" @click="manage(record)">Manage access</a-button>
            </div>
          </a-card>
        </template>
      </ResponsiveDataView>
    </template>

    <DoorAccessDrawer v-model:open="drawerOpen" :door="current" @changed="load" @gone="load" @stop="(m: string) => (stopped = m)" />
  </div>
</template>

<script setup lang="ts">
import { KeyOutlined, ReloadOutlined } from '@ant-design/icons-vue'
import ResponsiveDataView from '../../../../components/ResponsiveDataView.vue'
import DoorAccessDrawer from '../../../../components/spoc/DoorAccessDrawer.vue'
import { doorLocation, toDoorError, useDoorAccessService, type ClientDoor } from '../../../../composables/doorAccessService'

definePageMeta({ middleware: 'auth' })

const { listClientDoors } = useDoorAccessService()

const columns = [
  { title: 'Door', key: 'name' }, { title: 'Location', key: 'location' },
  { title: 'People with access', key: 'people', align: 'right' as const }, { title: '', key: 'actions' },
]

const doors = ref<ClientDoor[]>([])
const loading = ref(false)
const error = ref('')
// MISSING_COMPANY: the account has no company, so nothing on this page can work
const stopped = ref('')
const drawerOpen = ref(false)
const current = ref<ClientDoor | null>(null)

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    doors.value = await listClientDoors()
    // Keep the open drawer's door in step with the new counts
    if (current.value) current.value = doors.value.find(d => d.id === current.value!.id) ?? current.value
  } catch (err) {
    const e = toDoorError(err)
    if (e.code === 'MISSING_COMPANY') stopped.value = e.message
    else error.value = e.message
  } finally {
    loading.value = false
  }
}

const manage = (door: ClientDoor) => {
  current.value = door
  drawerOpen.value = true
}

onMounted(load)

defineExpose({ doors, stopped, error, load, manage })
</script>

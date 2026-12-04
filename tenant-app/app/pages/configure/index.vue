<template>
    <div class="space-y-6">
        <!-- Page Header -->
        <div class="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
            <div>
                <h1 class="text-2xl font-bold dark:text-white">Configure</h1>
                <p class="text-gray-600 dark:text-gray-400">Manage system settings and configurations</p>
            </div>
        </div>

        <!-- Mobile Tab Selector (visible on small screens) -->
        <div class="md:hidden">
            <a-select v-model:value="activeTab" class="w-full" size="large">
                <a-select-option v-for="tab in tabs" :key="tab.key" :value="tab.key">
                    <div class="flex items-center gap-2">
                        <component :is="tab.icon" />
                        {{ tab.label }}
                    </div>
                </a-select-option>
            </a-select>
        </div>

        <!-- Main Content with Collapsible Sidebar -->
        <div class="flex flex-col md:flex-row gap-4">
            <!-- Collapsible Vertical Tabs Sidebar (hidden on mobile) -->
            <a-card :class="[
                'hidden md:flex flex-col transition-all duration-300',
                sidebarCollapsed ? 'w-15' : 'w-56'
            ]" :bodyStyle="{ padding: '0px', display: 'flex', flexDirection: 'column', height: '100%' }">
                <!-- Tab Items -->
                <nav class="flex-1 p-2">
                    <button 
                        v-for="tab in tabs" 
                        :key="tab.key" 
                        @click="activeTab = tab.key" 
                        :class="[
                            'w-full flex items-center gap-3 px-3 py-3 rounded-lg text-left transition-colors duration-200 mb-1 cursor-pointer',
                            activeTab === tab.key
                                ? ''
                                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                        ]"
                        :style="activeTab === tab.key ? activeTabStyle : {}"
                    >
                        <component :is="tab.icon" class="text-lg flex-shrink-0" />
                        <span v-if="!sidebarCollapsed" class="font-medium truncate">{{ tab.label }}</span>
                    </button>
                </nav>

                <!-- Collapse Toggle Button -->
                <div class="p-2 border-t border-gray-200 dark:border-gray-800">
                    <button @click="sidebarCollapsed = !sidebarCollapsed"
                        class="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
                        <LeftOutlined v-if="!sidebarCollapsed" class="text-sm" />
                        <RightOutlined v-else class="text-sm" />
                        <span v-if="!sidebarCollapsed" class="text-sm">Collapse</span>
                    </button>
                </div>
            </a-card>

            <!-- Content Area -->
            <a-card class="flex-1 min-w-0" :bodyStyle="{ padding: '16px 24px' }">
                <LocationTab v-if="activeTab === 'location'" :canCreate="canCreate" :canUpdate="canUpdate" :canDelete="canDelete" />
                <HelpdeskTab v-if="activeTab === 'helpdesk'" :canCreate="canCreate" :canUpdate="canUpdate" :canDelete="canDelete" />
                <RoomMetaTab v-if="activeTab === 'roomMeta'" :canCreate="canCreate" :canUpdate="canUpdate" :canDelete="canDelete" />
                <CreditSystemTab v-if="activeTab === 'creditSystem'" :canCreate="canCreate" :canUpdate="canUpdate" :canDelete="canDelete" />
                <VisitorTab v-if="activeTab === 'visitor'" :canCreate="canCreate" :canUpdate="canUpdate" :canDelete="canDelete" />
                <InvoicingTab v-if="activeTab === 'invoicing'" :canCreate="canCreate" :canUpdate="canUpdate" :canDelete="canDelete" />
            </a-card>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import {
    EnvironmentOutlined,
    CustomerServiceOutlined,
    AppstoreOutlined,
    LeftOutlined,
    RightOutlined,
    CreditCardOutlined,
    IdcardOutlined,
    FileTextOutlined
} from '@ant-design/icons-vue'
import { useAuthStore } from '../../../stores/auth'

import LocationTab from '../../../components/configure/LocationTab.vue'
import HelpdeskTab from '../../../components/configure/HelpdeskTab.vue'
import RoomMetaTab from '../../../components/configure/RoomMetaTab.vue'
import CreditSystemTab from '../../../components/configure/CreditSystemTab.vue'
import VisitorTab from '../../../components/configure/VisitorTab.vue'
import InvoicingTab from '../../../components/configure/InvoicingTab.vue'

definePageMeta({
    middleware: 'auth'
})

const authStore = useAuthStore()
const canView = computed(() => authStore.hasPermission('configure:view'))
const canCreate = computed(() => authStore.hasPermission('configure:create'))
const canUpdate = computed(() => authStore.hasPermission('configure:update'))
const canDelete = computed(() => authStore.hasPermission('configure:delete'))

if (!canView.value) {
    navigateTo('/dashboard');
}

const tenantStore = useTenantStore()
const { isDark } = useTheme()
const sidebarCollapsed = ref(false)
const route = useRoute()
const activeTab = ref((route.query.tab as string) || 'location')

const tabs = computed(() => {
    const allTabs = [
        { key: 'location', label: 'Location', icon: EnvironmentOutlined },
        { key: 'helpdesk', label: 'Helpdesk', icon: CustomerServiceOutlined, module: 'helpdesk' as const },
        { key: 'roomMeta', label: 'Room Meta', icon: AppstoreOutlined, module: 'meeting_rooms' as const },
        { key: 'creditSystem', label: 'Credit System', icon: CreditCardOutlined },
        { key: 'visitor', label: 'Visitor Management', icon: IdcardOutlined, module: 'visitors' as const },
        { key: 'invoicing', label: 'Invoicing', icon: FileTextOutlined, module: 'invoices' as const }
    ]
    return allTabs.filter(tab => !tab.module || authStore.hasModule(tab.module))
})

watch(() => tabs.value.map(t => t.key), (keys) => {
    if (!keys.includes(activeTab.value)) {
        activeTab.value = keys[0] || 'location'
    }
}, { immediate: true })

// Refresh modules when entering the page to ensure permissions are up-to-date
onMounted(async () => {
    await authStore.fetchModules()
})

// Whitelabeled active tab style using tenant's primary color
const activeTabStyle = computed(() => {
    const primaryColor = tenantStore.primaryColor || '#3378ff'
    return {
        backgroundColor: isDark.value 
            ? `color-mix(in srgb, ${primaryColor} 20%, transparent)`
            : `color-mix(in srgb, ${primaryColor} 10%, transparent)`,
        color: isDark.value 
            ? `color-mix(in srgb, ${primaryColor} 60%, white)`
            : primaryColor
    }
})
</script>

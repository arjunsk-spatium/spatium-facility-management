<template>
    <div class="space-y-6">
        <!-- Header -->
        <div class="flex items-center justify-between">
            <div class="flex items-center gap-4">
                <NuxtLink to="/companies">
                    <a-button type="text">
                        <ArrowLeftOutlined /> Back
                    </a-button>
                </NuxtLink>
                <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-0">Company Details</h1>
            </div>
            <!-- Placeholder for status if available in future -->
            <!-- <a-tag v-if="company" color="blue">Active</a-tag> -->
        </div>

        <div v-if="loading" class="flex justify-center p-12">
            <a-spin size="large" />
        </div>

        <template v-else-if="company">
            <a-row :gutter="[24, 24]">
                <!-- Left Column (Main Info & Employees) -->
                <a-col :xs="24" :lg="16">
                    <div class="flex flex-col gap-6">
                        <!-- Main Info Card -->
                        <a-card>
                            <template #title>
                                <div class="flex items-center gap-3">
                                    <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">Company
                                        Information</span>
                                </div>
                            </template>
                            <template #extra>
                                <NuxtLink :to="`/companies/${company.id}/edit`">
                                    <a-button type="primary" ghost>
                                        <EditOutlined /> Edit Details
                                    </a-button>
                                </NuxtLink>
                            </template>

                            <!-- Logo Section -->
                            <div
                                class="flex items-center gap-4 mb-5 pb-5 border-b border-gray-100 dark:border-gray-700">
                                <div v-if="company.logo"
                                    class="w-20 h-20 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                                    <img :src="company.logo" :alt="company.name"
                                        class="w-full h-full object-contain p-1" />
                                </div>
                                <a-avatar v-else :size="64"
                                    class="flex-shrink-0 bg-primary-100 text-primary-600 text-xl font-semibold">
                                    {{ getInitials(company.name) }}
                                </a-avatar>
                                <div>
                                    <div class="text-lg font-semibold text-gray-900 dark:text-gray-100">{{ company.name
                                        }}</div>
                                    <div class="text-sm text-gray-500 dark:text-gray-400">{{ company.email_domain }}
                                    </div>
                                    <a-tag :color="company.status === 'active' ? 'green' : 'default'" class="mt-1">
                                        {{ company.status }}
                                    </a-tag>
                                </div>
                            </div>

                            <a-descriptions :column="{ xs: 1, sm: 2 }" bordered size="small">
                                <a-descriptions-item label="Company Name">{{ company.name }}</a-descriptions-item>
                                <a-descriptions-item label="Address">{{ company.contacts[0]?.address
                                }}</a-descriptions-item>
                                <a-descriptions-item label="GSTIN">{{ company.contacts[0]?.gstin || 'N/A'
                                }}</a-descriptions-item>
                                <a-descriptions-item label="Contact Name">{{ company.contacts[0]?.contact_name
                                }}</a-descriptions-item>
                                <a-descriptions-item label="Email">{{ company.contacts[0]?.email
                                }}</a-descriptions-item>
                                <a-descriptions-item label="Phone">{{ company.contacts[0]?.phone
                                }}</a-descriptions-item>
                            </a-descriptions>
                        </a-card>

                        <!-- Facilities List -->
                        <a-card>
                            <template #title>
                                <div class="flex justify-between items-center">
                                    <span
                                        class="font-semibold text-lg text-gray-900 dark:text-gray-100">Facilities</span>
                                    <a-button type="primary" size="small" @click="openAddFacilityModal">
                                        <PlusOutlined /> Add Facility
                                    </a-button>
                                </div>
                            </template>
                            <div v-if="companyFacilities.length === 0" class="text-center py-8 text-gray-500">
                                <BuildOutlined class="text-3xl mb-2" />
                                <p>No facilities assigned yet</p>
                            </div>
                            <div v-else class="space-y-3">
                                <div v-for="facility in companyFacilities" :key="facility.id"
                                    class="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                    <div class="flex items-center gap-3">
                                        <BuildOutlined class="text-primary-500 text-lg" />
                                        <div>
                                            <div class="font-medium text-gray-900 dark:text-gray-100">{{
                                                facility.facility_name || facility.name || 'Facility' }}
                                            </div>
                                            <div class="text-xs text-gray-500">
                                                <span v-if="facility.tower_name">{{ facility.tower_name }}</span>
                                                <span v-if="facility.tower_name && facility.floor_name"> • </span>
                                                <span v-if="facility.floor_name">{{ facility.floor_name }}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div class="flex gap-2">
                                        <a-button type="text" size="small" class="text-blue-500"
                                            @click="generateQR(facility.facility_id, company.name)"
                                            title="Generate QR Code">
                                            <QrcodeOutlined />
                                        </a-button>
                                        <a-button type="text" size="small" class="text-red-500"
                                            @click="deleteFacility(facility.id!)" title="Remove Facility">
                                            <DeleteOutlined />
                                        </a-button>
                                    </div>
                                </div>
                            </div>
                        </a-card>

                        <!-- Door system (Spintly) -->
                        <DoorSystemCard v-if="canViewDoors" :company-id="company.id" :company-name="company.name" />

                        <!-- Employee List -->
                        <a-card :loading="employeesLoading">
                            <template #title>
                                <div class="flex justify-between items-center">
                                    <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">Employee
                                        List</span>
                                    <a-button type="primary" size="small" @click="openAddEmployeeModal">
                                        <PlusOutlined /> Add Employee
                                    </a-button>
                                </div>
                            </template>
                            <a-table :dataSource="employees" :columns="employeeColumns" :pagination="{
                                current: employeePage,
                                pageSize: employeePageSize,
                                total: employeeTotal,
                                showSizeChanger: true,
                                pageSizeOptions: ['10', '20', '50', '100'],
                                showTotal: (total: number) => `Total ${total} employees`
                            }" @change="handleEmployeeTableChange" rowKey="id" size="small">
                                <template #bodyCell="{ column, record }">
                                    <template v-if="column.key === 'actions'">
                                        <a-button type="link" size="small" @click="openEditEmployeeModal(record)">
                                            <EditOutlined /> Edit
                                        </a-button>
                                    </template>
                                </template>
                            </a-table>
                        </a-card>

                        <!-- Booking History -->
                        <a-card data-testid="booking-history-card">
                            <template #title>
                                <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">Booking
                                    History</span>
                            </template>
                            <a-table :dataSource="bookings" :columns="bookingColumns" :loading="bookingsLoading"
                                :pagination="{
                                    current: bookingPage,
                                    pageSize: bookingPageSize,
                                    total: bookingTotal,
                                    showSizeChanger: true,
                                    pageSizeOptions: ['10', '20', '50', '100'],
                                    showTotal: (total: number) => `Total ${total} bookings`
                                }" @change="handleBookingTableChange" rowKey="id" size="small"
                                :scroll="{ x: 820 }">
                                <template #bodyCell="{ column, record }">
                                    <template v-if="column.key === 'booking_date'">
                                        {{ formatBookingDate(record.booking_date) }}
                                    </template>
                                    <template v-else-if="column.key === 'time'">
                                        {{ formatBookingTime(record.start_time) }} - {{ formatBookingTime(record.end_time) }}
                                    </template>
                                    <template v-else-if="column.key === 'meeting_room_name'">
                                        {{ record.meeting_room_name || '-' }}
                                    </template>
                                    <template v-else-if="column.key === 'user_name'">
                                        {{ record.user_name || '-' }}
                                    </template>
                                    <template v-else-if="column.key === 'credits_used'">
                                        {{ record.credits_used ? record.credits_used.toLocaleString() : '-' }}
                                    </template>
                                    <template v-else-if="column.key === 'amount_charged'">
                                        {{ formatAmount(record.amount_charged) }}
                                    </template>
                                    <template v-else-if="column.key === 'booking_status'">
                                        <a-tag :color="getBookingStatusTag(record.booking_status).color">
                                            {{ getBookingStatusTag(record.booking_status).label }}
                                        </a-tag>
                                    </template>
                                </template>
                            </a-table>
                        </a-card>

                        <!-- Visitors List -->
                        <a-card :loading="visitorsLoading">
                            <template #title>
                                <div class="flex justify-between items-center">
                                    <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">Visitors
                                        List</span>
                                </div>
                            </template>
                            <ResponsiveDataView :columns="visitorColumns" :data="visitors" :loading="visitorsLoading"
                                :row-key="(record: any) => record.id" :pagination="true">
                                <template #bodyCell="{ column, record }">
                                    <template v-if="column.key === 'visitor_type'">
                                        {{ formatVisitorType(record.visitor_type) }}
                                    </template>
                                    <template v-if="column.key === 'status'">
                                        <a-tag
                                            :color="record.status === 'Approved' ? 'green' : record.status === 'Pending' ? 'orange' : 'default'">
                                            {{ record.status }}
                                        </a-tag>
                                    </template>
                                    <template
                                        v-if="column.key === 'appointment_time' || column.key === 'check_in_time'">
                                        {{ formatDate(record[column.dataIndex as keyof typeof record]) }}
                                    </template>
                                </template>

                                <!-- Mobile Card Content -->
                                <template #mobileCard="{ record }">
                                    <a-card class="mb-4" size="small">
                                        <div class="flex justify-between items-start mb-2">
                                            <span class="font-semibold text-gray-900 dark:text-gray-100">{{ record.name
                                            }}</span>
                                            <a-tag
                                                :color="record.status === 'Approved' ? 'green' : record.status === 'Pending' ? 'orange' : 'default'">
                                                {{ record.status }}
                                            </a-tag>
                                        </div>
                                        <div class="grid grid-cols-1 gap-1 text-sm text-gray-600 dark:text-gray-400">
                                            <div v-if="record.visitor_type"><span class="font-medium">Type:</span> {{
                                                formatVisitorType(record.visitor_type) }}</div>
                                            <div v-if="record.appointment_time"><span class="font-medium">Expected
                                                    In:</span> {{ formatDate(record.appointment_time) }}</div>
                                            <div v-if="record.check_in_time"><span class="font-medium">Check In:</span>
                                                {{ formatDate(record.check_in_time) }}</div>
                                            <div v-if="record.facility_name"><span class="font-medium">Facility:</span>
                                                {{ record.facility_name }}</div>
                                        </div>
                                    </a-card>
                                </template>
                            </ResponsiveDataView>
                        </a-card>
                    </div>
                </a-col>

                <!-- Right Column (Credits & SPOC) -->
                <a-col :xs="24" :lg="8">
                    <div class="flex flex-col gap-6">
                        <!-- Credits Card (only shown when credit system is enabled) -->
                        <a-card v-if="creditSystemEnabled" :loading="creditLoading">
                            <template #title>
                                <div class="flex justify-between items-center">
                                    <span class="font-semibold text-gray-900 dark:text-gray-100">Credits</span>
                                    <div class="flex gap-2">
                                        <a-tooltip title="View History">
                                            <a-button type="text" size="small"
                                                class="text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400"
                                                @click="openHistoryDrawer">
                                                <HistoryOutlined />
                                            </a-button>
                                        </a-tooltip>
                                        <a-tooltip title="Edit Credits">
                                            <a-button type="text" size="small"
                                                class="text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400"
                                                @click="openCreditModal">
                                                <EditOutlined />
                                            </a-button>
                                        </a-tooltip>
                                    </div>
                                </div>
                            </template>
                            <div class="grid grid-cols-3 gap-4 text-center">
                                <div>
                                    <div class="text-xs text-gray-500 dark:text-gray-400 mb-1">Allotted</div>
                                    <div class="text-xl font-bold text-gray-800 dark:text-gray-100">{{ credits.alloted
                                        }}</div>
                                </div>
                                <div>
                                    <div class="text-xs text-gray-500 dark:text-gray-400 mb-1">Used</div>
                                    <div class="text-xl font-bold text-orange-600">{{ credits.used }}</div>
                                </div>
                                <div>
                                    <div class="text-xs text-gray-500 dark:text-gray-400 mb-1">Balance</div>
                                    <div class="text-xl font-bold text-green-600">{{ credits.balance }}</div>
                                </div>
                            </div>
                            <div class="mt-4 pt-4 border-t border-gray-100 dark:border-gray-700/50">
                                <a-progress :percent="Math.round((credits.used / credits.alloted) * 100)"
                                    status="active" :stroke-color="{ '0%': '#108ee9', '100%': '#87d068' }" />
                                <div class="text-xs text-right mt-1 text-gray-500">Usage</div>
                            </div>
                        </a-card>

                        <!-- SPOC Details -->
                        <a-card>
                            <template #title>
                                <div class="flex justify-between items-center">
                                    <span class="font-semibold text-lg text-gray-900 dark:text-gray-100">SPOC
                                        Details</span>
                                    <a-button type="link" size="small" @click="openAddSpocModal">Add SPOC</a-button>
                                </div>
                            </template>

                            <div class="grid grid-cols-1 xl:grid-cols-2 gap-3 overflow-y-auto px-1"
                                style="max-height: 400px;">
                                <div v-for="(item, index) in spocs" :key="index"
                                    class="relative group border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 rounded-lg p-3 hover:shadow-md transition-shadow">

                                    <!-- Actions -->
                                    <div class="absolute top-2 right-2 flex gap-1 z-10">
                                        <a-button type="text" shape="circle" size="small"
                                            class="text-blue-500 h-6 w-6 min-w-[24px]" @click="editSpoc(index)">
                                            <EditOutlined class="text-xs" />
                                        </a-button>
                                        <a-popconfirm title="Are you sure you want to delete this SPOC?" ok-text="Yes" cancel-text="No" @confirm="deleteSpoc(index)">
                                            <a-button type="text" shape="circle" size="small"
                                                class="text-red-500 h-6 w-6 min-w-[24px]">
                                                <DeleteOutlined class="text-xs" />
                                            </a-button>
                                        </a-popconfirm>
                                    </div>

                                    <div class="flex flex-col items-center mb-2 mt-1">
                                        <a-avatar :size="48" class="bg-primary-100 text-primary-600 mb-2 block">
                                            {{ getInitials(item.name) }}
                                        </a-avatar>
                                        <h3 class="font-medium text-sm mb-0 text-gray-900 dark:text-white text-center leading-tight truncate w-full px-2"
                                            :title="item.name">{{ item.name
                                            }}</h3>
                                        <p
                                            class="text-xs text-gray-500 dark:text-gray-400 text-center truncate w-full px-2">
                                            {{
                                                item.designation }}</p>
                                    </div>

                                    <div class="space-y-1.5 pt-2 border-t border-gray-200 dark:border-gray-700">
                                        <div class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 truncate"
                                            :title="item.email">
                                            <MailOutlined class="text-gray-400 shrink-0" />
                                            <span class="truncate">{{ item.email }}</span>
                                        </div>
                                        <div
                                            class="flex items-center gap-2 text-xs text-gray-600 dark:text-gray-300 truncate">
                                            <PhoneOutlined class="text-gray-400 shrink-0" />
                                            <span>{{ item.phone }}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </a-card>
                    </div>
                </a-col>
            </a-row>
        </template>

        <div v-else class="text-center p-12 text-gray-500">
            <div class="text-4xl mb-4">🏢</div>
            <h3 class="text-lg font-medium text-gray-900 dark:text-gray-100">Company not found</h3>
            <NuxtLink to="/companies">
                <a-button class="mt-4">Return to List</a-button>
            </NuxtLink>
        </div>

        <!-- Edit Credits Modal (only when credit system enabled) -->
        <a-modal v-if="creditSystemEnabled" v-model:open="isCreditModalVisible" title="Edit Credits"
            @ok="handleCreditOk" :confirm-loading="creditSaving">
            <a-form layout="vertical">
                <a-form-item label="Monthly Credit Allocation">
                    <a-input-number v-model:value="creditForm.monthly_credit_allocation" class="w-full" :min="0" />
                </a-form-item>
                <a-form-item label="Balance">
                    <a-input-number v-model:value="creditForm.balance" class="w-full" :min="0" />
                </a-form-item>
                <div class="bg-gray-50 dark:bg-gray-800 p-3 rounded text-sm">
                    <div class="flex justify-between mb-1">
                        <span>Monthly Allocation:</span>
                        <span class="font-bold">{{ creditForm.monthly_credit_allocation }}</span>
                    </div>
                    <div class="flex justify-between">
                        <span>Balance:</span>
                        <span class="font-bold" :class="creditForm.balance >= 0 ? 'text-green-600' : 'text-red-500'">{{
                            creditForm.balance }}</span>
                    </div>
                </div>
            </a-form>
        </a-modal>

        <!-- Credit History Drawer -->
        <a-drawer v-model:open="isHistoryDrawerVisible" title="Credit Transaction History" placement="right"
            :width="560">
            <div v-if="historyLoading" class="flex justify-center py-12">
                <a-spin size="large" />
            </div>
            <template v-else>
                <!-- Balance Summary -->
                <div v-if="historySummary" class="mb-4 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                    <div class="flex justify-between items-center">
                        <div>
                            <div class="text-xs text-gray-500 dark:text-gray-400">Company</div>
                            <div class="font-semibold text-gray-900 dark:text-gray-100">{{ historySummary.company_name
                                }}</div>
                        </div>
                        <div class="text-right">
                            <div class="text-xs text-gray-500 dark:text-gray-400">Current Balance</div>
                            <div class="text-xl font-bold text-green-600">{{ (historySummary.current_balance ?? 0).toLocaleString() }}</div>
                        </div>
                    </div>
                    <div class="mt-2 text-xs text-gray-400">{{ historySummary.total_transactions }} transaction(s)</div>
                </div>

                <a-table :dataSource="creditHistory" :columns="historyColumns" size="small"
                    :pagination="{ pageSize: 10 }" rowKey="id">
                    <template #bodyCell="{ column, record }">
                        <template v-if="column.key === 'transaction_type'">
                            <a-tag :color="getTransactionTypeTag(record.transaction_type, record.credits).color">
                                {{ getTransactionTypeTag(record.transaction_type, record.credits).label }}
                            </a-tag>
                        </template>
                        <template v-if="column.key === 'credits'">
                            <span
                                :class="isPositiveTransaction(record) ? 'text-green-600 dark:text-green-400 font-semibold' : 'text-red-500 dark:text-red-400 font-semibold'">
                                {{ isPositiveTransaction(record) ? '+' : '-' }}{{ Math.abs(record.credits ?? 0).toLocaleString() }}
                            </span>
                        </template>
                        <template v-if="column.key === 'balance_after'">
                            <span class="font-medium">{{ (record.balance_after ?? 0).toLocaleString() }}</span>
                        </template>
                        <template v-if="column.key === 'reference_type'">
                            <div>
                                <span class="text-gray-700 dark:text-gray-200 text-xs font-medium">
                                    {{ formatReferenceType(record.reference_type) }}
                                </span>
                                <div v-if="record.reference_id" class="text-[11px] text-gray-400 dark:text-gray-500 font-mono truncate max-w-xs" :title="record.reference_id">
                                    Ref: {{ record.reference_id }}
                                </div>
                                <div v-if="record.metadata?.reason" class="text-xs text-gray-400 mt-0.5">
                                    {{ record.metadata.reason }}
                                </div>
                                <div v-else-if="record.metadata?.source" class="text-[11px] text-gray-400 dark:text-gray-500 mt-0.5">
                                    Source: {{ record.metadata.source }}
                                    <span v-if="record.metadata?.allocated"> · Allocated: {{ record.metadata.allocated.toLocaleString() }}</span>
                                </div>
                            </div>
                        </template>
                        <template v-if="column.key === 'created_at'">
                            {{ formatDate(record.created_at) }}
                        </template>
                    </template>
                </a-table>
            </template>
        </a-drawer>

        <!-- Edit/Add SPOC Modal -->
        <a-modal v-model:open="isSpocModalVisible" :title="editingSpocId ? 'Edit SPOC' : 'Add SPOC'" @ok="handleSpocOk"
            :confirm-loading="spocSaving">
            <a-form ref="spocFormRef" :model="spocForm" :rules="spocRules" layout="vertical">
                <a-form-item label="Full Name" name="full_name" required>
                    <a-input v-model:value="spocForm.full_name" placeholder="Enter full name" />
                </a-form-item>
                <a-form-item label="Email" name="email" required>
                    <a-input v-model:value="spocForm.email" placeholder="Enter email address" type="email" />
                </a-form-item>
                <a-form-item label="Phone" name="phone_number" required>
                    <PhoneInput v-model="spocForm.phone_number" />
                </a-form-item>
            </a-form>
        </a-modal>

        <!-- Add/Edit Employee Modal -->
        <a-modal v-model:open="isEmployeeModalVisible" :title="editingEmployeeId ? 'Edit Employee' : 'Add Employee'"
            @ok="handleEmployeeOk" :confirm-loading="employeeSaving">
            <a-form ref="employeeFormRef" :model="employeeForm" :rules="employeeRules" layout="vertical">
                <a-form-item label="Full Name" name="full_name" required>
                    <a-input v-model:value="employeeForm.full_name" placeholder="Enter full name" />
                </a-form-item>
                <a-form-item label="Email" name="email" required>
                    <a-input v-model:value="employeeForm.email" placeholder="Enter email address" type="email" />
                </a-form-item>
                <a-form-item label="Phone" name="phone_number">
                    <PhoneInput v-model="employeeForm.phone_number" />
                </a-form-item>
            </a-form>
        </a-modal>

        <!-- Add Facility Modal -->
        <a-modal v-model:open="isFacilityModalVisible" title="Add Facility" @ok="handleFacilityOk"
            :confirm-loading="facilityLoading">
            <a-form ref="facilityFormRef" :model="facilityForm" :rules="facilityRules" layout="vertical">
                <a-form-item label="Facility" name="facility_id" required>
                    <a-select v-model:value="facilityForm.facility_id" placeholder="Select Facility"
                        @change="onFacilityChange" :loading="facilitiesLoading" show-search option-filter-prop="children">
                        <a-select-option v-for="facility in facilities" :key="facility.id" :value="facility.id">
                            {{ facility.name }}
                        </a-select-option>
                    </a-select>
                </a-form-item>
                <a-form-item label="Tower (Optional)" name="tower_id">
                    <a-select v-model:value="facilityForm.tower_id" placeholder="Select Tower" @change="onTowerChange"
                        :loading="towersLoading" :disabled="!facilityForm.facility_id" allow-clear>
                        <a-select-option v-for="tower in towers" :key="tower.id" :value="tower.id">
                            {{ tower.name }}
                        </a-select-option>
                    </a-select>
                </a-form-item>
                <a-form-item label="Floor (Optional)" name="floor_id">
                    <a-select v-model:value="facilityForm.floor_id" placeholder="Select Floor" :loading="floorsLoading"
                        :disabled="!facilityForm.tower_id" allow-clear>
                        <a-select-option v-for="floor in floors" :key="floor.id" :value="floor.id">
                            {{ floor.name }}
                        </a-select-option>
                    </a-select>
                </a-form-item>
            </a-form>
        </a-modal>

        <!-- User Already Exists Confirmation Modal -->
        <a-modal v-model:open="existingUserConfirmVisible" title="User Already Exists" @ok="handleConfirmExistingUser"
            :confirmLoading="existingUserSaving">
            <p>{{ existingUserMessage }}</p>
            <p>Do you want to add this person to the {{ existingUserAppLabel }}?</p>
        </a-modal>

    </div>
</template>

<script setup lang="ts">
import { onMounted, computed, ref, reactive } from 'vue'
import { useRoute } from 'vue-router'
import { useNuxtApp } from '#app'
import { useTenantService } from '../../../../composables/tenantService'
import { useCompanyStore } from '../../../../stores/company'
import { useFacilityService, type Facility, type Tower, type Floor } from '../../../../composables/facilityService'
import {
    ArrowLeftOutlined,
    EditOutlined,
    MailOutlined,
    PhoneOutlined,
    HistoryOutlined,
    DeleteOutlined,
    PlusOutlined,
    BuildOutlined,
    QrcodeOutlined
} from '@ant-design/icons-vue'
import { message } from 'ant-design-vue'
import ResponsiveDataView from '../../../../components/ResponsiveDataView.vue'
import DoorSystemCard from '../../../../components/companies/DoorSystemCard.vue'
import { useAuthStore } from '../../../../stores/auth'

const route = useRoute()
const { $api } = useNuxtApp()
const store = useCompanyStore()
const facilityService = useFacilityService()

const company = computed(() => store.currentCompany)
const loading = computed(() => store.loading)
const companyFacilities = computed(() => store.currentCompanyFacilities)
const canViewDoors = computed(() => useAuthStore().hasPermission('companies-door-access:view'))

// --- Credit System ---
const creditSystemEnabled = ref(false)
const creditLoading = ref(false)
const creditSaving = ref(false)

const credits = ref({
    alloted: 0,
    used: 0,
    balance: 0
})

const isCreditModalVisible = ref(false)
const creditForm = reactive({
    monthly_credit_allocation: 0,
    balance: 0
})

const isHistoryDrawerVisible = ref(false)
const historyLoading = ref(false)
const creditHistory = ref<any[]>([])
const historySummary = ref<{ company_name: string; current_balance: number; total_transactions: number } | null>(null)
const historyColumns = [
    { title: 'Type', dataIndex: 'transaction_type', key: 'transaction_type', width: 90 },
    { title: 'Credits', dataIndex: 'credits', key: 'credits', align: 'right' as const, width: 90 },
    { title: 'Balance', dataIndex: 'balance_after', key: 'balance_after', align: 'right' as const, width: 90 },
    { title: 'Reference', dataIndex: 'reference_type', key: 'reference_type' },
    { title: 'Date', dataIndex: 'created_at', key: 'created_at', width: 140 },
]

const getTransactionTypeTag = (type: string, credits?: number) => {
    const lower = (type || '').toLowerCase()
    if (lower === 'credit') return { color: 'green', label: 'Credit' }
    if (lower === 'debit') return { color: 'red', label: 'Debit' }
    if (lower === 'adjustment') {
        return { color: credits !== undefined && credits < 0 ? 'orange' : 'blue', label: 'Adjustment' }
    }
    if (lower === 'refund') return { color: 'cyan', label: 'Refund' }
    return { color: 'default', label: type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Unknown' }
}

const isPositiveTransaction = (record: any) => {
    if (typeof record.credits === 'number') {
        return record.credits >= 0
    }
    return record.transaction_type?.toLowerCase() === 'credit'
}

// Booking history (server-side paginated)
const bookings = ref<any[]>([])
const bookingsLoading = ref(false)
const bookingPage = ref(1)
const bookingPageSize = ref(10)
const bookingTotal = ref(0)
const bookingColumns = [
    { title: 'Booking ID', dataIndex: 'booking_id', key: 'booking_id', width: 130 },
    { title: 'Date', dataIndex: 'booking_date', key: 'booking_date', width: 110 },
    { title: 'Time', key: 'time', width: 150 },
    { title: 'Room', dataIndex: 'meeting_room_name', key: 'meeting_room_name' },
    { title: 'Booked By', dataIndex: 'user_name', key: 'user_name' },
    { title: 'Credits', dataIndex: 'credits_used', key: 'credits_used', width: 80 },
    { title: 'Price', dataIndex: 'amount_charged', key: 'amount_charged', width: 90 },
    { title: 'Status', dataIndex: 'booking_status', key: 'booking_status', width: 110 },
]

const fetchBookings = async () => {
    const companyId = route.params.id as string
    bookingsLoading.value = true
    try {
        const params = new URLSearchParams({
            company_id: companyId,
            page: String(bookingPage.value),
            page_size: String(bookingPageSize.value),
        })
        const result = await $api<any>(`/api/portal/bookings/bookings/?${params.toString()}`)
        if (result.success && result.data) {
            const list = Array.isArray(result.data) ? result.data : (result.data.results || [])
            bookings.value = list
            bookingTotal.value = Array.isArray(result.data) ? list.length : (result.data.count ?? list.length)
        }
    } catch (err) {
        console.error('Failed to fetch bookings:', err)
        bookings.value = []
        bookingTotal.value = 0
    } finally {
        bookingsLoading.value = false
    }
}

const handleBookingTableChange = (pagination: any) => {
    const newSize = pagination.pageSize ?? bookingPageSize.value
    bookingPage.value = newSize !== bookingPageSize.value ? 1 : (pagination.current ?? 1)
    bookingPageSize.value = newSize
    fetchBookings()
}

const formatBookingDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    const [y, m, d] = dateStr.split('-')
    return y && m && d ? `${d}/${m}/${y}` : dateStr // DD/MM/YYYY
}

const formatBookingTime = (time: string | null) => {
    if (!time) return '-'
    const [h, m] = time.split(':').map(Number)
    if (h === undefined || isNaN(h)) return time
    const period = h >= 12 ? 'PM' : 'AM'
    return `${h % 12 || 12}:${String(m ?? 0).padStart(2, '0')} ${period}`
}

const formatAmount = (amount: string | number | null) => {
    if (amount === null || amount === undefined || amount === '') return '-'
    const n = Number(amount)
    return isNaN(n) ? '-' : `₹${n.toLocaleString('en-IN')}`
}

const getBookingStatusTag = (status: string) => {
    const s = (status || '').toUpperCase()
    if (s === 'CONFIRMED') return { color: 'green', label: 'Confirmed' }
    if (s === 'CANCELLED') return { color: 'red', label: 'Cancelled' }
    if (s === 'COMPLETED') return { color: 'blue', label: 'Completed' }
    if (s === 'INPROGRESS') return { color: 'processing', label: 'In Progress' }
    if (s === 'PENDING') return { color: 'orange', label: 'Pending' }
    return { color: 'default', label: status || '-' }
}


// SPOCs (app_name: client_portal)
const spocs = ref<any[]>([])
const spocsLoading = ref(false)
const spocSaving = ref(false)
const isSpocModalVisible = ref(false)
const editingSpocId = ref<string | null>(null)
const spocFormRef = ref()
const spocForm = reactive({
    full_name: '',
    email: '',
    phone_number: ''
})
const spocRules = {
    full_name: [{ required: true, message: 'Please enter full name', trigger: 'blur' }],
    email: [
        { required: true, message: 'Please enter email', trigger: 'blur' },
        { type: 'email', message: 'Please enter a valid email', trigger: 'blur' }
    ]
}

// Visitors
const visitors = ref<any[]>([])
const visitorsLoading = ref(false)
const visitorColumns = [
    { title: 'Name', dataIndex: 'name', key: 'name' },
    { title: 'Visitor Type', dataIndex: 'visitor_type', key: 'visitor_type' },
    { title: 'Status', dataIndex: 'status', key: 'status' },
    { title: 'Facility', dataIndex: 'facility_name', key: 'facility_name' },
    { title: 'Expected In', dataIndex: 'appointment_time', key: 'appointment_time' },
    { title: 'Check In', dataIndex: 'check_in_time', key: 'check_in_time' },
]

// Employees (app_name: hub)
const employees = ref<any[]>([])
const employeesLoading = ref(false)
const employeeSaving = ref(false)
const isEmployeeModalVisible = ref(false)
const employeePage = ref(1)
const employeePageSize = ref(10)
const employeeTotal = ref(0)
const editingEmployeeId = ref<string | null>(null)
const employeeFormRef = ref()
const employeeForm = reactive({
    full_name: '',
    email: '',
    phone_number: ''
})
const employeeRules = {
    full_name: [{ required: true, message: 'Please enter full name', trigger: 'blur' }],
    email: [
        { required: true, message: 'Please enter email', trigger: 'blur' },
        { type: 'email', message: 'Please enter a valid email', trigger: 'blur' }
    ]
}

const employeeColumns = [
    { title: 'Name', dataIndex: 'full_name', key: 'full_name' },
    { title: 'Email', dataIndex: 'email', key: 'email' },
    { title: 'Phone', dataIndex: 'phone_number', key: 'phone_number' },
    { title: 'Actions', key: 'actions', width: 100 },
]

// Existing user confirmation (422 handling)
const existingUserConfirmVisible = ref(false)
const existingUserSaving = ref(false)
const existingUserId = ref('')
const existingUserMessage = ref('')
const existingUserAppName = ref('')
const existingUserAppLabel = computed(() => existingUserAppName.value === 'hub' ? 'employee portal' : 'client portal')

const handleUserCreationError = (err: any, appName: 'hub' | 'client_portal'): boolean => {
    if (err.data?.code === 'USER_CREATION_ERROR' && err.data?.error?.type === 'VALIDATION_ERROR') {
        const userIdError = err.data?.error?.fields?.user_id?.[0]
        const emailError = err.data?.error?.fields?.email?.[0]
        if (userIdError) {
            existingUserId.value = userIdError.message
            existingUserMessage.value = emailError?.message || 'User already exists in another app.'
            existingUserAppName.value = appName
            existingUserConfirmVisible.value = true
            return true
        }
        if (emailError?.message) {
            message.error(emailError.message)
            return true
        }
    }
    return false
}

// Facilities
const isFacilityModalVisible = ref(false)
const facilityLoading = ref(false)
const facilitiesLoading = ref(false)
const towersLoading = ref(false)
const floorsLoading = ref(false)
const facilities = ref<Facility[]>([])
const towers = ref<Tower[]>([])
const floors = ref<Floor[]>([])
const facilityFormRef = ref()
const facilityForm = reactive({
    facility_id: undefined as string | undefined,
    tower_id: undefined as string | undefined,
    floor_id: undefined as string | undefined
})
const facilityRules = {
    facility_id: [{ required: true, message: 'Please select a facility', trigger: 'change' }]
}

// --- Actions: Credits ---

const fetchCreditConfig = async () => {
    try {
        const { getTenantConfig, getCurrentTenantId } = useTenantService()
        const config = await getTenantConfig(getCurrentTenantId())
        creditSystemEnabled.value = config?.credit_system_enabled ?? false
    } catch (err) {
        creditSystemEnabled.value = false
    }
}

const fetchWallet = async () => {
    const companyId = route.params.id as string
    creditLoading.value = true
    try {
        const result = await $api<any>(`/api/portal/companies/wallets/?company=${companyId}`)
        let wallet = null
        if (result.success && Array.isArray(result.data) && result.data.length > 0) {
            wallet = result.data[0]
        } else if (result.success && result.data?.results?.length > 0) {
            wallet = result.data.results[0]
        }
        if (wallet) {
            credits.value.alloted = wallet.monthly_credit_allocation ?? 0
            credits.value.balance = wallet.balance ?? 0
            credits.value.used = credits.value.alloted - credits.value.balance
        }
    } catch (err) {
        console.error('Failed to fetch wallet:', err)
    } finally {
        creditLoading.value = false
    }
}

const openCreditModal = () => {
    creditForm.monthly_credit_allocation = credits.value.alloted
    creditForm.balance = credits.value.balance
    isCreditModalVisible.value = true
}

const handleCreditOk = async () => {
    const companyId = route.params.id as string
    creditSaving.value = true
    try {
        const result = await $api<any>('/api/portal/companies/wallets/', {
            method: 'POST',
            body: {
                company: companyId,
                monthly_credit_allocation: creditForm.monthly_credit_allocation,
                balance: creditForm.balance
            }
        })
        if (result.success) {
            message.success('Credits updated successfully')
            await fetchWallet()
        } else {
            message.error('Failed to update credits')
        }
    } catch (err) {
        message.error('Failed to update credits')
    } finally {
        creditSaving.value = false
        isCreditModalVisible.value = false
    }
}

const openHistoryDrawer = async () => {
    isHistoryDrawerVisible.value = true
    await fetchWalletTransactions()
}

const fetchWalletTransactions = async () => {
    const companyId = route.params.id as string
    historyLoading.value = true
    try {
        const result = await $api<any>(`/api/portal/users/org_portal/wallet-transactions/?company_id=${companyId}`)
        if (result.success && result.data) {
            creditHistory.value = result.data.transactions || []
            historySummary.value = {
                company_name: result.data.company_name || '',
                current_balance: result.data.current_balance ?? 0,
                total_transactions: result.data.total_transactions ?? 0
            }
        }
    } catch (err) {
        console.error('Failed to fetch wallet transactions:', err)
        message.error('Failed to load transaction history')
    } finally {
        historyLoading.value = false
    }
}

const formatReferenceType = (type: string) => {
    if (!type || type === '--') return 'N/A'
    return type
        .split('_')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
}

// --- Actions: Users (Employees & SPOCs) ---

const fetchEmployees = async () => {
    const companyId = route.params.id as string
    employeesLoading.value = true
    try {
        const result = await $api<any>(`/api/portal/users/org_portal/list/?app_name=hub&company_id=${companyId}&page=${employeePage.value}&page_size=${employeePageSize.value}`)
        let users: any[] = []
        if (result.success && Array.isArray(result.data)) {
            users = result.data
            employeeTotal.value = users.length
        } else if (result.success && result.data?.results) {
            users = result.data.results
            employeeTotal.value = result.data.count ?? users.length
        }
        employees.value = users.map((u: any) => ({
            id: u.id,
            full_name: u.full_name || u.email?.split('@')[0] || 'Unknown',
            email: u.email,
            phone_number: u.phone_number
        }))
    } catch (err) {
        console.error('Failed to fetch employees:', err)
    } finally {
        employeesLoading.value = false
    }
}

const handleEmployeeTableChange = (pagination: any) => {
    employeePage.value = pagination.current || 1
    employeePageSize.value = pagination.pageSize || 10
    fetchEmployees()
}

const fetchSpocs = async () => {
    const companyId = route.params.id as string
    spocsLoading.value = true
    try {
        const result = await $api<any>(`/api/portal/users/org_portal/list/?app_name=client_portal&company_id=${companyId}`)
        let users: any[] = []
        if (result.success && Array.isArray(result.data)) {
            users = result.data
        } else if (result.success && result.data?.results) {
            users = result.data.results
        }
        // Filter only users who have client_portal in their apps array
        spocs.value = users
            .filter((u: any) => u.apps && u.apps.some((app: string) => app.toLowerCase() === 'client portal'))
            .map((u: any) => ({
                id: u.id,
                name: u.full_name || u.email?.split('@')[0] || 'Unknown',
                email: u.email,
                phone: u.phone_number,
                designation: 'SPOC'
            }))
    } catch (err) {
        console.error('Failed to fetch SPOCs:', err)
    } finally {
        spocsLoading.value = false
    }
}

// --- Employee Actions ---

const openAddEmployeeModal = () => {
    editingEmployeeId.value = null
    employeeForm.full_name = ''
    employeeForm.email = ''
    employeeForm.phone_number = ''
    employeeFormRef.value?.clearValidate?.()
    isEmployeeModalVisible.value = true
}

const openEditEmployeeModal = (record: any) => {
    editingEmployeeId.value = record.id
    employeeForm.full_name = record.full_name || ''
    employeeForm.email = record.email || ''
    employeeForm.phone_number = record.phone_number || ''
    employeeFormRef.value?.clearValidate?.()
    isEmployeeModalVisible.value = true
}

const handleEmployeeOk = async () => {
    if (employeeFormRef.value?.validate) {
        try {
            await employeeFormRef.value.validate()
        } catch {
            return
        }
    }
    employeeSaving.value = true
    try {
        const { getCurrentTenantId } = useTenantService()
        const companyId = route.params.id as string
        const tenantId = getCurrentTenantId()

        if (editingEmployeeId.value) {
            // Edit
            await $api<any>(`/api/portal/users/org_portal/${editingEmployeeId.value}/update/`, {
                method: 'PATCH',
                body: {
                    full_name: employeeForm.full_name,
                    email: employeeForm.email,
                    phone_number: employeeForm.phone_number,
                    tenant_id: tenantId,
                    company_id: companyId,
                    app_name: 'hub'
                }
            })
            message.success('Employee updated successfully')
        } else {
            // Create
            await $api<any>('/api/portal/users/org_portal/create/', {
                method: 'POST',
                body: {
                    app_name: 'hub',
                    full_name: employeeForm.full_name,
                    email: employeeForm.email,
                    phone_number: employeeForm.phone_number,
                    company_id: companyId
                }
            })
            message.success('Employee added successfully')
        }
        await fetchEmployees()
        isEmployeeModalVisible.value = false
    } catch (err: any) {
        if (!handleUserCreationError(err, 'hub')) {
            const apiErrorMsg = err?.data?.message || err?.data?.error?.message || err?.data?.error || err?.message || 'Failed to save employee'
            message.error(typeof apiErrorMsg === 'string' ? apiErrorMsg : 'Failed to save employee')
        }
    } finally {
        employeeSaving.value = false
    }
}

// --- SPOC Actions ---

const openAddSpocModal = () => {
    editingSpocId.value = null
    spocForm.full_name = ''
    spocForm.email = ''
    spocForm.phone_number = ''
    spocFormRef.value?.clearValidate?.()
    isSpocModalVisible.value = true
}

const editSpoc = (index: number) => {
    const spoc = spocs.value[index]
    editingSpocId.value = spoc.id || null
    spocForm.full_name = spoc.name || ''
    spocForm.email = spoc.email || ''
    spocForm.phone_number = spoc.phone || ''
    spocFormRef.value?.clearValidate?.()
    isSpocModalVisible.value = true
}

const deleteSpoc = async (index: number) => {
    const spoc = spocs.value[index]
    const spocId = spoc?.id
    if (!spocId) {
        spocs.value.splice(index, 1)
        message.success('SPOC deleted successfully')
        return
    }
    try {
        await $api<any>(`/api/portal/users/org_portal/${spocId}/delete/`, {
            method: 'DELETE'
        })
        message.success('SPOC deleted successfully')
        await fetchSpocs()
    } catch (err: any) {
        try {
            await $api<any>(`/api/portal/users/${spocId}/delete/`, {
                method: 'DELETE'
            })
            message.success('SPOC deleted successfully')
            await fetchSpocs()
        } catch (innerErr: any) {
            const errMsg = innerErr?.data?.message || err?.data?.message || 'Failed to delete SPOC'
            message.error(errMsg)
        }
    }
}

const handleSpocOk = async () => {
    if (spocFormRef.value?.validate) {
        try {
            await spocFormRef.value.validate()
        } catch {
            return
        }
    }
    spocSaving.value = true
    try {
        const companyId = route.params.id as string

        if (editingSpocId.value) {
            // Edit - BUG_08 fix: use org_portal endpoint instead of opstrack
            await $api<any>(`/api/portal/users/org_portal/${editingSpocId.value}/update/`, {
                method: 'PATCH',
                body: {
                    full_name: spocForm.full_name,
                    email: spocForm.email,
                    phone_number: spocForm.phone_number,
                    company_id: companyId,
                    app_name: 'client_portal'
                }
            })
            message.success('SPOC updated successfully')
        } else {
            // Create - use org_portal create endpoint
            await $api<any>('/api/portal/users/org_portal/create/', {
                method: 'POST',
                body: {
                    app_name: 'client_portal',
                    full_name: spocForm.full_name,
                    email: spocForm.email,
                    phone_number: spocForm.phone_number,
                    company_id: companyId
                }
            })
            message.success('SPOC added successfully')
        }
        await fetchSpocs()
        isSpocModalVisible.value = false
    } catch (err: any) {
        if (!handleUserCreationError(err, 'client_portal')) {
            const apiErrorMsg = err?.data?.message || err?.data?.error?.message || err?.data?.error || err?.message || 'Failed to save SPOC'
            message.error(typeof apiErrorMsg === 'string' ? apiErrorMsg : 'Failed to save SPOC')
        }
    } finally {
        spocSaving.value = false
    }
}

const handleConfirmExistingUser = async () => {
    existingUserSaving.value = true
    existingUserConfirmVisible.value = false
    try {
        await $api<any>(`/api/portal/users/org_portal/${existingUserId.value}/update/`, {
            method: 'PATCH',
            body: {
                app_name: existingUserAppName.value,
                company_id: route.params.id as string,
                full_name: existingUserAppName.value === 'hub' ? employeeForm.full_name : spocForm.full_name,
                email: existingUserAppName.value === 'hub' ? employeeForm.email : spocForm.email,
                phone_number: existingUserAppName.value === 'hub' ? employeeForm.phone_number : spocForm.phone_number,
            }
        })
        message.success('User added successfully')
        if (existingUserAppName.value === 'hub') {
            await fetchEmployees()
        } else {
            await fetchSpocs()
        }
    } catch (err) {
        message.error('Failed to add existing user')
    } finally {
        existingUserSaving.value = false
    }
}

// --- Actions: Facilities ---

const openAddFacilityModal = async () => {
    facilityForm.facility_id = undefined
    facilityForm.tower_id = undefined
    facilityForm.floor_id = undefined
    facilityFormRef.value?.clearValidate?.()
    towers.value = []
    floors.value = []
    isFacilityModalVisible.value = true

    // Load facilities
    facilitiesLoading.value = true
    try {
        const response = await facilityService.getFacilities()
        facilities.value = response.facilities
    } catch (err) {
        message.error('Failed to load facilities')
    } finally {
        facilitiesLoading.value = false
    }
}

const onFacilityChange = async (facilityId: string) => {
    facilityForm.tower_id = undefined
    facilityForm.floor_id = undefined
    towers.value = []
    floors.value = []

    if (!facilityId) return

    towersLoading.value = true
    try {
        towers.value = await facilityService.getTowers(facilityId)
    } catch (err) {
        message.error('Failed to load towers')
    } finally {
        towersLoading.value = false
    }
}

const onTowerChange = async (towerId: string) => {
    facilityForm.floor_id = undefined
    floors.value = []

    if (!towerId) return

    floorsLoading.value = true
    try {
        floors.value = await facilityService.getFloors(towerId)
    } catch (err) {
        message.error('Failed to load floors')
    } finally {
        floorsLoading.value = false
    }
}

const handleFacilityOk = async () => {
    if (facilityFormRef.value?.validate) {
        try {
            await facilityFormRef.value.validate()
        } catch {
            return
        }
    }

    facilityLoading.value = true
    try {
        const payload = {
            company: route.params.id as string,
            facility_id: facilityForm.facility_id,
            ...(facilityForm.tower_id && { tower_id: facilityForm.tower_id }),
            ...(facilityForm.floor_id && { floor_id: facilityForm.floor_id })
        }

        await store.createCompanyFacilityMappingAction(payload)
        await store.fetchCompanyFacilitiesAction(route.params.id as string)
        message.success('Facility added successfully')
        isFacilityModalVisible.value = false
    } catch (err: any) {
        const errMsg = err?.data?.message || err?.data?.error?.message || err?.data?.error || err?.message || 'Failed to add facility'
        message.error(typeof errMsg === 'string' ? errMsg : 'Failed to add facility')
    } finally {
        facilityLoading.value = false
    }
}

const deleteFacility = async (mappingId: string) => {
    try {
        await store.deleteCompanyFacilityMappingAction(mappingId)
        message.success('Facility removed successfully')
    } catch (err: any) {
        message.error(err?.data?.message || err?.message || 'Failed to remove facility')
    }
}

const generateQR = async (facilityId: string, companyName: string) => {
    try {
        const companyId = route.params.id as string
        await store.generateCompanyQRCode(companyId, companyName, facilityId)
        message.success('QR Code generated successfully')
    } catch (err: any) {
        const errMsg = err?.data?.message || err?.data?.error?.message || err?.data?.error || err?.data?.detail || err?.message
        message.error(typeof errMsg === 'string' && errMsg ? errMsg : 'Failed to generate QR Code')
    }
}

// --- Helpers ---

const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleString(undefined, {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
    })
}

const formatVisitorType = (type: string) => {
    if (type === 'pre_invite') return 'Pre-Invite'
    if (type === 'walk_in') return 'Walk-in'
    return type
}

const getInitials = (name: string) => {
    if (!name) return ''
    return name
        .split(' ')
        .map(word => word[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
}

const fetchVisitors = async () => {
    const companyId = route.params.id as string
    visitorsLoading.value = true
    try {
        const { authFetch } = useAuthFetch()
        const result = await authFetch<any>(`/api/portal/visitors/client/visitors/?company_id=${companyId}`)
        if (result.success && result.data?.results) {
            visitors.value = result.data.results
        } else if (result.success && Array.isArray(result.data)) {
            visitors.value = result.data
        }
    } catch (err) {
        console.error('Failed to fetch visitors:', err)
    } finally {
        visitorsLoading.value = false
    }
}

// --- Lifecycle ---

onMounted(async () => {
    const id = route.params.id as string
    if (id) {
        await store.fetchCompany(id)
        await store.fetchCompanyFacilitiesAction(id)
        // Fetch employees and SPOCs from API
        await fetchEmployees()
        await fetchSpocs()
        await fetchVisitors()
        fetchBookings()
        // Check if credit system is enabled, then fetch wallet
        await fetchCreditConfig()
        if (creditSystemEnabled.value) {
            await fetchWallet()
        }
    }
})
</script>

<style scoped>
:deep(.ant-card) {
    border-radius: 12px;
}

:deep(.ant-descriptions-item-label) {
    color: #6b7280;
    /* text-gray-500 */
    font-size: 0.875rem;
}

:deep(.ant-descriptions-item-content) {
    font-weight: 500;
}
</style>

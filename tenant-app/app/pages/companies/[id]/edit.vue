<template>
    <div class="space-y-6">
        <div class="flex items-center space-x-4">
            <NuxtLink :to="`/companies/${route.params.id}`">
                <a-button type="text">
                    <template #icon>
                        <ArrowLeftOutlined />
                    </template>
                </a-button>
            </NuxtLink>
            <h1 class="text-2xl font-bold text-gray-900 dark:text-white">Edit Company</h1>
        </div>

        <div v-if="loading && !currentCompany" class="flex justify-center p-12">
            <a-spin size="large" />
        </div>

        <div v-else-if="currentCompany" class="flex flex-col items-center gap-6">
            <a-card class="w-full sm:max-w-4xl" :bodyStyle="{ padding: '16px 24px' }">
                <CompanyForm :initial-values="formInitialValues" submit-text="Save Changes" :loading="loading"
                    @submit="handleUpdate" @cancel="handleCancel" />
            </a-card>
            <CompanyDocumentsCard :company-id="currentCompany.id" class="w-full sm:max-w-4xl" />
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useCompanyStore } from '../../../../stores/company'
import { message } from 'ant-design-vue'
import { ArrowLeftOutlined } from '@ant-design/icons-vue'
import type { CompanyContact } from '../../../../composables/companyService'
import CompanyDocumentsCard from '../../../../components/companies/CompanyDocumentsCard.vue'
import CompanyForm from '../../../../components/companies/CompanyForm.vue'

interface FormInitialValues {
    name: string
    status: 'active' | 'inactive'
    email_domain: string
    logo: string | null
    contactName: string
    email: string
    address: string
    phone: string
    gstin: string
    contactId?: string
    billingState: string | null
    isBillingContact: boolean
}

const router = useRouter()
const route = useRoute()
const store = useCompanyStore()

const loading = computed(() => store.loading)

const currentCompany = computed(() => store.currentCompany)

const formInitialValues = computed<FormInitialValues>(() => {
    const company = store.currentCompany
    if (!company || !company.contacts) {
        return {
            name: '',
            status: 'active',
            email_domain: '',
            logo: null,
            contactName: '',
            email: '',
            address: '',
            phone: '',
            gstin: '',
            billingState: null,
            isBillingContact: true
        }
    }
    const contact: Partial<CompanyContact> = (Array.isArray(company.contacts) ? company.contacts[0] : null) || {}
    return {
        name: company.name,
        status: company.status,
        email_domain: company.email_domain || '',
        logo: company.logo || null,
        contactName: contact.contact_name || '',
        email: contact.email || '',
        address: contact.address || '',
        phone: contact.phone || '',
        gstin: contact.gstin || '',
        contactId: contact.id,
        billingState: contact.billing_state ?? null,
        // A company's only contact is its billing contact unless another one exists
        isBillingContact: company.contacts.length > 1 ? !!contact.is_billing_contact : true
    }
})

onMounted(async () => {
    const id = route.params.id as string
    if (id) {
        await store.fetchCompany(id)
    }
})

const handleCancel = () => {
    router.push(`/companies/${route.params.id}`)
}

const handleUpdate = async (formData: any) => {
    try {
        const id = route.params.id as string
        await store.updateCompanyAction(id, formData)
        await store.fetchCompany(id)
        message.success('Company updated successfully')
        await router.push(`/companies/${id}`)
    } catch (e: any) {
        message.error(e?.data?.message || 'Failed to update company')
    }
}
</script>

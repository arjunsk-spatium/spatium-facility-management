export interface CompanyContact {
    id?: string;
    contact_name: string;
    email: string;
    address: string;
    ship_to_address?: string;
    gstin?: string;
    phone: string;
    billing_state?: string | null;
    is_billing_contact?: boolean;
}

/** Company-level (KYC) document types. Agreement documents are uploaded on the termsheet. */
export type KycDocumentType = "aadhar" | "pan" | "incorporation_certificate" | "gst_certificate" | "gstr_filing" | "udyam_certificate";
export const KYC_DOCUMENT_TYPES: { value: KycDocumentType; label: string }[] = [
    { value: "aadhar", label: "Aadhar" },
    { value: "pan", label: "PAN" },
    { value: "incorporation_certificate", label: "Company Incorporation Certificate" },
    { value: "gst_certificate", label: "GST Certificate" },
    { value: "gstr_filing", label: "GSTR Filing" },
    { value: "udyam_certificate", label: "Udyam Registration Certificate" },
];

export interface CompanyDocument {
    id: string;
    company: string;
    termsheet: string | null;
    document_type: string;
    document_type_display: string;
    file: string;
    original_filename: string;
    file_size: number;
    created_at: string;
}

export interface Company {
    id: string;
    name: string;
    status: "active" | "inactive";
    email_domain?: string;
    logo?: string;
    contacts: CompanyContact[];
}

export interface CompanyInsights {
    summary: {
        total_companies: number;
        active_companies: number;
        inactive_companies: number;
        total_revenue: number;
        new_last_30_days: number;
    };
    status_distribution: Array<{
        status: string;
        count: number;
    }>;
    revenue_trend: Array<{
        month: string;
        month_key: string;
        revenue: number;
        growth_percentage: number | null;
    }>;
    top_companies_by_tickets: Array<{
        company_name: string;
        ticket_count: number;
    }>;
    // Meeting room bookings in the selected range (cancelled excluded).
    // total = money_on_bookings + credit_spent_on_bookings added as raw numbers (rupees + credits).
    // Monthly booking revenue over the selected range; total = money + credits (raw numbers)
    booking_revenue_trend?: Array<{
        month: string;
        month_key: string;
        money_on_bookings: number;
        credit_spent_on_bookings: number;
        total: number;
    }>;
    booking_insights?: {
        // Every booking in the range, cancelled ones included
        total_bookings: number;
        // Cancelled bookings in the same range (already part of total_bookings).
        // money_on_bookings / credit_spent_on_bookings exclude cancelled bookings.
        cancelled_bookings?: number;
        money_on_bookings: number;
        credit_spent_on_bookings: number;
        total: number;
    };
}

export interface CompanyFacilityMapping {
    id?: string;
    company: string;
    facility_id: string;
    tower_id?: string;
    floor_id?: string;
    facility_name?: string;
    tower_name?: string;
    floor_name?: string;
}

export interface CreateCompanyFacilityMappingPayload {
    company: string;
    facility_id: string;
    tower_id?: string;
    floor_id?: string;
}

const MOCK_COMPANIES: Company[] = [
    {
        id: "1",
        name: "Tech Corp",
        status: "active",
        contacts: {
            contact_name: "John Smith",
            email: "john.smith@techcorp.com",
            address: "123 Tech Street, Bangalore",
            phone: "+91 98765 43210",
            gstin: "29ABCDE1234F1ZH",
        },
    },
    {
        id: "2",
        name: "Biz Solutions",
        status: "active",
        contacts: {
            contact_name: "Jane Doe",
            email: "jane.doe@bizsolutions.com",
            address: "456 Business Park, Mumbai",
            phone: "+91 87654 32109",
            gstin: "27FGHIJ5678K2ZP",
        },
    },
    {
        id: "3",
        name: "Global Enterprises",
        status: "active",
        contacts: {
            contact_name: "Raj Kumar",
            email: "raj.kumar@globalent.com",
            address: "789 Corporate Tower, Delhi",
            phone: "+91 76543 21098",
            gstin: "07KLMNO9012L3ZQ",
        },
    },
];

export interface CompanyListParams {
    page?: number;
    page_size?: number;
    search?: string;
}

export interface CreateCompanyPayload {
    name: string;
    status: "active" | "inactive";
    email_domain?: string;
    logo?: File;
    contacts: CompanyContact[];
}

export const useCompanyService = () => {
    const { $api } = useNuxtApp();
    const config = useRuntimeConfig();
    const baseUrl = config.public.apiBaseUrl;

    const delay = (ms: number) =>
        new Promise((resolve) => setTimeout(resolve, ms));

    const buildUrl = (endpoint: string): string => {
        const url = endpoint.startsWith("http")
            ? endpoint
            : `${baseUrl}${endpoint}`;
        return url;
    };

    const getCompanies = async (params: CompanyListParams = {}): Promise<{
        companies: Company[];
        count: number;
        next: string | null;
        previous: string | null;
    }> => {
        const url = buildUrl("/api/portal/companies/");
        const query: any = {};
        if (params.page) query.page = params.page;
        if (params.page_size) query.page_size = params.page_size;
        if (params.search) query.search = params.search;

        const response = await $api<{
            success: boolean;
            data: { count: number; next: string | null; previous: string | null; results: Company[] };
        }>(url, { method: "GET", query: { page: params.page || 1, page_size: params.page_size || 1, ...query } });
        return {
            companies: response.data?.results || [],
            count: response.data?.count || 0,
            next: response.data?.next || null,
            previous: response.data?.previous || null,
        };
    };

    const getAllCompanies = async (params: CompanyListParams = {}): Promise<{
        companies: Company[];
        count: number;
        next: string | null;
        previous: string | null;
    }> => {
        const url = buildUrl("/api/portal/all_companies/");
        const query: any = {};
        if (params.page) query.page = params.page;
        if (params.page_size) query.page_size = params.page_size;
        if (params.search) query.search = params.search;

        const response = await $api<{
            success: boolean;
            data: { count: number; next: string | null; previous: string | null; results: Company[] };
        }>(url, { method: "GET", query: { page: params.page || 1, page_size: params.page_size || 10, ...query } });
        return {
            companies: response.data?.results || [],
            count: response.data?.count || 0,
            next: response.data?.next || null,
            previous: response.data?.previous || null,
        };
    };

    const getCompanyById = async (id: string): Promise<Company | null> => {
        const url = buildUrl(`/api/portal/all_companies/${id}/`);
        try {
            const response = await $api<{ success: boolean; data: Company }>(
                url,
                { method: "GET" },
            );
            return response.data;
        } catch (error: any) {
            if (error.statusCode === 404) return null;
            throw error;
        }
    };

    const createCompany = async (
        data: CreateCompanyPayload,
    ): Promise<Company> => {
        const url = buildUrl("/api/portal/companies/");

        const formData = new FormData();
        formData.append("name", data.name);
        formData.append("status", data.status);
        formData.append("contacts", JSON.stringify(data.contacts));
        if (data.email_domain) formData.append("email_domain", data.email_domain);

        if (data.logo) {
            formData.append("logo", data.logo);
        }

        const response = await $api<Company>(url, {
            method: "POST",
            body: formData,
        });
        return response;
    };

    const updateCompany = async (
        id: string,
        data: Partial<CreateCompanyPayload>,
    ): Promise<Company | null> => {
        const url = buildUrl(`/api/portal/companies/${id}/`);

        const formData = new FormData();
        if (data.name !== undefined) formData.append("name", data.name);
        if (data.status !== undefined) formData.append("status", data.status);
        if (data.email_domain !== undefined) formData.append("email_domain", data.email_domain);
        if (data.contacts !== undefined)
            formData.append("contacts", JSON.stringify(data.contacts));
        if (data.logo instanceof File) formData.append("logo", data.logo);

        const response = await $api<Company>(url, {
            method: "PATCH",
            body: formData,
        });
        return response;
    };

    const getInsights = async (startDate?: string, endDate?: string): Promise<CompanyInsights> => {
        try {
            const url = buildUrl("/api/portal/dashboard/company-insights/");
            const query: Record<string, string> = {}
            if (startDate) query.start_date = startDate
            if (endDate) query.end_date = endDate
            const response = await $api<{
                success: boolean;
                data: CompanyInsights;
            }>(url, {
                method: "GET",
                query,
            });
            return response.data;
        } catch (error) {
            console.warn("Using mock insights data");
            const total = MOCK_COMPANIES.length;
            return {
                summary: {
                    total_companies: total,
                    active_companies: total,
                    inactive_companies: 0,
                    total_revenue: total * 1000,
                    new_last_30_days: 1,
                },
                status_distribution: [
                    { status: "active", count: total },
                    { status: "inactive", count: 0 },
                ],
                revenue_trend: [
                    { month: "Jan 2026", month_key: "2026-01-01", revenue: 0, growth_percentage: 0 },
                    { month: "Feb 2026", month_key: "2026-02-01", revenue: 0, growth_percentage: 0 },
                    { month: "Mar 2026", month_key: "2026-03-01", revenue: 0, growth_percentage: 0 },
                ],
                top_companies_by_tickets: [],
            };
        }
    };

    const getCompanyFacilities = async (companyId: string): Promise<CompanyFacilityMapping[]> => {
        const url = buildUrl("/api/portal/companies/mappings/");
        const response = await $api<any>(url, { 
            method: "GET",
            query: { company: companyId }
        });
        if (Array.isArray(response)) return response;
        if (Array.isArray(response?.data?.results)) return response.data.results;
        if (Array.isArray(response?.data)) return response.data;
        if (Array.isArray(response?.results)) return response.results;
        return [];
    };

    const createCompanyFacilityMapping = async (
        data: CreateCompanyFacilityMappingPayload
    ): Promise<CompanyFacilityMapping> => {
        const url = buildUrl("/api/portal/companies/mappings/");
        const response = await $api<any>(url, {
            method: "POST",
            body: data,
        });
        return response?.data || response;
    };

    const deleteCompanyFacilityMapping = async (mappingId: string): Promise<void> => {
        const url = buildUrl(`/api/portal/companies/mappings/${mappingId}/`);
        await $api(url, {
            method: "DELETE",
        });
    };

    /** The company's documents that are not linked to a termsheet. */
    const getCompanyDocuments = async (companyId: string): Promise<CompanyDocument[]> => {
        const response = await $api<any>(buildUrl("/api/portal/companies/documents/"), {
            query: { company: companyId, ordering: "-created_at", page: 1, page_size: 100 },
        });
        const rows: CompanyDocument[] = Array.isArray(response?.data?.results) ? response.data.results
            : Array.isArray(response?.data) ? response.data : [];
        return rows.filter((d) => !d.termsheet);
    };

    const uploadCompanyDocument = async (companyId: string, type: KycDocumentType, file: File): Promise<CompanyDocument> => {
        const body = new FormData();
        body.append("company", companyId);
        body.append("document_type", type);
        body.append("file", file);
        const response = await $api<any>(buildUrl("/api/portal/companies/documents/"), { method: "POST", body });
        return response?.data;
    };

    const deleteCompanyDocument = async (id: string): Promise<void> => {
        await $api(buildUrl(`/api/portal/companies/documents/${id}/`), { method: "DELETE" });
    };

    const deleteCompany = async (id: string): Promise<void> => {
        const url = buildUrl(`/api/portal/companies/${id}/`);
        await $api(url, {
            method: "DELETE",
        });
    };

    const generateCompanyQRCode = async (
        companyId: string,
        companyName: string,
        facilityId: string,
    ): Promise<void> => {
        const domain = window.location.origin;
        const fullUrl = `${domain}/public/visitor/register?facility_id=${facilityId}&company_id=${companyId}`;

        const response = await $api<Blob>(
            "/api/portal/visitors/client/qr-code/pdf/",
            {
                method: "POST",
                body: {
                    full_url: fullUrl,
                    facility_name: companyName,
                },
                responseType: "blob",
            },
        );

        const url = window.URL.createObjectURL(response);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${companyName}-qrcode.zip`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    };

    return {
        getCompanies,
        getAllCompanies,
        getCompanyById,
        createCompany,
        updateCompany,
        deleteCompany,
        getInsights,
        getCompanyFacilities,
        createCompanyFacilityMapping,
        deleteCompanyFacilityMapping,
        generateCompanyQRCode,
        getCompanyDocuments,
        uploadCompanyDocument,
        deleteCompanyDocument,
    };
};

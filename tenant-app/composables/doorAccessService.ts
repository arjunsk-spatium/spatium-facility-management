// Company door unlock (Spintly): tenant admin and SPOC API.
// The backend decides everything from `code`; show `message` as given.
// The client secret is write-only: it is never returned, stored or logged here.

export interface Paged<T> { count: number; next: string | null; previous: string | null; results: T[] }

export interface DoorCredential {
    id: string
    /** null for the company default */
    facility_id?: string | null
    provider_name: string
    masked_client_id: string
    client_secret_set: boolean
    api_base_url: string
    token_url: string
    is_active: boolean
    last_verified_at: string | null
}

/** One row per facility mapped to the company. `credential` is the facility's own; `uses` says which one its doors use. */
export interface FacilityDoorCredential {
    facility_id: string
    facility_name: string
    credential: DoorCredential | null
    uses: 'facility' | 'company_default' | 'none'
    /** false when the credential in use is off or missing: doors there can't be added or unlocked */
    ready: boolean
    active_door_count: number
}

/** GET door-credentials/ (plural): the whole Door system card in one call. */
export interface CompanyDoorCredentials {
    default: DoorCredential | null
    facilities: FacilityDoorCredential[]
}

/** PUT door-credential body. Leave a key out to keep the saved value. */
export interface DoorCredentialInput {
    client_id?: string
    client_secret?: string
    is_active?: boolean
    api_base_url?: string
    token_url?: string
}

export interface CompanyDoor {
    id: string
    company: string
    company_name: string
    facility_id: string
    facility_name: string | null
    tower_id: string | null
    tower_name: string | null
    floor_id: string | null
    floor_name: string | null
    wing_id: string | null
    wing_name: string | null
    name: string
    organization_id: string
    access_point_id: string
    door_opening_timeout: number
    is_active: boolean
    active_access_count: number
    created_at: string
    updated_at: string
}

export interface CompanyDoorInput {
    company?: string
    facility_id?: string
    tower_id?: string | null
    floor_id?: string | null
    wing_id?: string | null
    name?: string
    organization_id?: string
    access_point_id?: string
    door_opening_timeout?: number
    is_active?: boolean
}

export interface DoorListParams {
    company_id?: string
    facility_id?: string
    is_active?: boolean
    page?: number
    page_size?: number
}

export interface DoorLog {
    id: string
    request_id: string
    created_at: string
    status: 'success' | 'failure'
    error_message: string | null
    company_id: string
    door_id: string | null
    door_name: string | null
    user_id: string
    user_name: string | null
    ip_address: string | null
}

export interface DoorLogParams {
    company_id?: string
    door_id?: string
    user_id?: string
    status?: 'success' | 'failure'
    from?: string
    to?: string
    page?: number
    page_size?: number
}

// ── SPOC (client portal) ───────────────────────────────────────────
// SPOC responses never carry organization_id or access_point_id, and SPOC calls never send tenant or company IDs.

export interface ClientDoor {
    id: string
    name: string
    facility_id: string
    facility_name: string | null
    tower_name: string | null
    floor_name: string | null
    wing_name: string | null
    active_access_count: number
}

export interface DoorAccessEntry {
    user_id: string
    user_name: string | null
    valid_until: string | null
    granted_at: string
    granted_by_name: string | null
}

export interface EmployeeDoor {
    door_id: string
    door_name: string
    facility_id: string
    valid_until: string | null
    granted_at: string
}

export interface GrantResult { granted: string[]; skipped: string[] }
export interface RevokeResult { revoked: number }
export interface EmployeeDoorsResult { granted: string[]; revoked: string[] }

/** Up to this many people per give-access request. */
export const MAX_GRANT = 500

/** Who may be given doors: active employees with the Hub app (unknown Hub status is left to the backend). */
export const canHaveDoorAccess = (e: { status?: string; hasHubApp?: boolean }) =>
    (e.status ?? 'active').toLowerCase() === 'active' && e.hasHubApp !== false

/** SPOC lists come in one page unless paged; accept a bare array too. */
const listOf = <T>(data: any): T[] => (Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : [])

/** A success response: the envelope's code and message with its data. */
export interface DoorResult<T> { code: string; message: string; data: T }

// ── errors ──────────────────────────────────────────────────────────

export interface DoorApiError {
    status: number
    code: string
    message: string
    /** Per-field messages: VALIDATION_ERROR error.fields, or error.details.field for a business error. */
    fields: Record<string, string>
    details: Record<string, any>
}

// Business codes whose field is known even when the backend leaves error.details.field out
const CODE_FIELD: Record<string, string> = {
    COMPANY_INACTIVE: 'company',
    COMPANY_NOT_FOUND: 'company',
    COMPANY_CHANGE_NOT_ALLOWED: 'company',
    FACILITY_NOT_MAPPED: 'facility_id',
    ACCESS_POINT_IN_USE: 'access_point_id',
}

export const toDoorError = (err: any): DoorApiError => {
    const env = err?.data ?? {}
    const code: string = env.code || (err?.statusCode === 403 ? 'PERMISSION_DENIED' : 'UNKNOWN')
    const message: string = env.message || 'Something went wrong. Please try again.'
    const details: Record<string, any> = env.error?.details ?? {}
    const fields: Record<string, string> = {}
    if (code === 'VALIDATION_ERROR' && env.error?.fields) {
        for (const [field, errors] of Object.entries<any>(env.error.fields)) {
            const first = Array.isArray(errors) ? errors[0] : errors
            fields[field] = typeof first === 'string' ? first : first?.message ?? message
        }
    } else {
        const field = typeof details.field === 'string' ? details.field : CODE_FIELD[code]
        if (field) fields[field] = message
    }
    return { status: err?.statusCode ?? 0, code, message, fields, details }
}

// ── pure helpers ────────────────────────────────────────────────────

/** "HQ · Tower A · Floor 3", skipping missing parts. */
export const doorLocation = (d: { facility_name?: string | null; tower_name?: string | null; floor_name?: string | null; wing_name?: string | null }) =>
    [d.facility_name, d.tower_name, d.floor_name, d.wing_name].filter(Boolean).join(' · ')

export const doorPermissions = (permissions: string[]) => {
    const has = (a: string) => permissions.includes(`companies-door-access:${a}`)
    const view = has('view'), create = has('create'), update = has('update'), remove = has('delete')
    return {
        view, create, update, delete: remove,
        /** Test connection needs create or update. */
        test: create || update,
        /** Saving the credential: create the first time, update afterwards. */
        saveCredential: (exists: boolean) => (exists ? update : create),
    }
}

export interface CredentialForm {
    client_id: string
    client_secret: string
    is_active: boolean
    api_base_url: string
    token_url: string
}

/**
 * The PUT body. Create: client_id and client_secret are required, is_active is sent, the URLs are left out.
 * Edit: only what changed; a blank secret is left out, which keeps the saved one.
 */
export const buildCredentialPayload = (form: CredentialForm, existing: DoorCredential | null): DoorCredentialInput => {
    const clientId = form.client_id.trim()
    if (!existing) return { client_id: clientId, client_secret: form.client_secret, is_active: form.is_active }
    const body: DoorCredentialInput = {}
    if (clientId) body.client_id = clientId
    if (form.client_secret) body.client_secret = form.client_secret
    if (form.is_active !== existing.is_active) body.is_active = form.is_active
    if (form.api_base_url.trim() !== (existing.api_base_url || '')) body.api_base_url = form.api_base_url.trim()
    if (form.token_url.trim() !== (existing.token_url || '')) body.token_url = form.token_url.trim()
    return body
}

const DOOR_FIELDS = ['facility_id', 'tower_id', 'floor_id', 'wing_id', 'name', 'organization_id', 'access_point_id', 'door_opening_timeout'] as const

/** PATCH body with the changed fields only. An emptied optional location is sent as null. */
export const changedDoorFields = (door: CompanyDoor, form: CompanyDoorInput): CompanyDoorInput => {
    const body: Record<string, any> = {}
    for (const f of DOOR_FIELDS) {
        const next = form[f] === undefined || form[f] === '' ? null : form[f]
        const prev = door[f] ?? null
        if (next !== prev) body[f] = next
    }
    return body
}

// ── API ─────────────────────────────────────────────────────────────

export const useDoorAccessService = () => {
    const { $api } = useNuxtApp()
    const B = '/api/portal/companies'
    const C = '/api/portal/client'
    const call = async <T>(url: string, opts: { method?: string; query?: Record<string, any>; body?: any } = {}): Promise<DoorResult<T>> => {
        const res = await $api<any>(url, opts)
        return { code: res?.code ?? '', message: res?.message ?? '', data: res?.data as T }
    }
    const credentialUrl = (companyId: string, facilityId?: string | null) =>
        facilityId ? `${B}/${companyId}/facilities/${facilityId}/door-credential/` : `${B}/${companyId}/door-credential/`
    const paged = (q: { page?: number; page_size?: number }) => ({ page: q.page ?? 1, page_size: Math.min(q.page_size ?? 10, 100) })

    return {
        /** The company default and every mapped facility's credential, for the Door system card. */
        getDoorCredentials: async (companyId: string): Promise<CompanyDoorCredentials> => {
            const d = (await call<CompanyDoorCredentials>(`${B}/${companyId}/door-credentials/`)).data
            return { default: d?.default ?? null, facilities: Array.isArray(d?.facilities) ? d.facilities : [] }
        },
        /** One credential: the company default, or a facility's own when facilityId is given. null when none is saved. */
        getDoorCredential: async (companyId: string, facilityId?: string | null) =>
            (await call<DoorCredential | null>(credentialUrl(companyId, facilityId))).data ?? null,
        /** Creates (201) or updates (200): DOOR_CREDENTIAL_SAVED. */
        saveDoorCredential: (companyId: string, body: DoorCredentialInput, facilityId?: string | null) =>
            call<DoorCredential>(credentialUrl(companyId, facilityId), { method: 'PUT', body }),
        /** CREDENTIAL_OK; CREDENTIAL_INVALID / CREDENTIAL_NOT_CONFIGURED are thrown. A facility test never uses the default. */
        testDoorCredential: (companyId: string, facilityId?: string | null) =>
            call<DoorCredential>(`${credentialUrl(companyId, facilityId)}test/`, { method: 'POST' }),
        /** DOOR_CREDENTIAL_DELETED: the facility's doors go back to the company default. The default itself can't be deleted (405). */
        deleteFacilityDoorCredential: (companyId: string, facilityId: string) =>
            call<null>(credentialUrl(companyId, facilityId), { method: 'DELETE' }),

        listDoors: async (q: DoorListParams = {}) =>
            (await call<Paged<CompanyDoor>>(`${B}/doors/`, { query: { ...q, ...paged(q) } })).data,
        createDoor: (body: CompanyDoorInput) => call<CompanyDoor>(`${B}/doors/`, { method: 'POST', body }),
        updateDoor: (id: string, body: CompanyDoorInput) => call<CompanyDoor>(`${B}/doors/${id}/`, { method: 'PATCH', body }),
        deleteDoor: (id: string) => call<null>(`${B}/doors/${id}/`, { method: 'DELETE' }),

        listDoorLogs: async (q: DoorLogParams = {}) =>
            (await call<Paged<DoorLog>>(`${B}/door-logs/`, { query: { ...q, ...paged(q) } })).data,

        // SPOC
        listClientDoors: async () => listOf<ClientDoor>((await call<any>(`${C}/doors/`)).data),
        listDoorAccess: async (doorId: string) => listOf<DoorAccessEntry>((await call<any>(`${C}/doors/${doorId}/access/`)).data),
        /** DOOR_ACCESS_GRANTED: `skipped` already had access. valid_until is left out for no end date. */
        grantDoorAccess: (doorId: string, userIds: string[], validUntil?: string | null) =>
            call<GrantResult>(`${C}/doors/${doorId}/access/`, {
                method: 'POST', body: validUntil ? { user_ids: userIds, valid_until: validUntil } : { user_ids: userIds },
            }),
        /** DOOR_ACCESS_REVOKED. DELETE with a JSON body. */
        revokeDoorAccess: (doorId: string, userIds: string[]) =>
            call<RevokeResult>(`${C}/doors/${doorId}/access/`, { method: 'DELETE', body: { user_ids: userIds } }),
        getEmployeeDoors: async (userId: string) => listOf<EmployeeDoor>((await call<any>(`${C}/employees/${userId}/doors/`)).data),
        /** EMPLOYEE_DOORS_UPDATED. Replaces the set: [] removes every door. */
        setEmployeeDoors: (userId: string, doorIds: string[]) =>
            call<EmployeeDoorsResult>(`${C}/employees/${userId}/doors/`, { method: 'PUT', body: { door_ids: doorIds } }),
    }
}

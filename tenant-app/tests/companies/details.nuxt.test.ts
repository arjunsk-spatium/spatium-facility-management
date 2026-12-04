import { describe, it, expect, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CompanyDetailsPage from '../../app/pages/companies/[id]/index.vue'
import { createTestingPinia } from '@pinia/testing'
import { useCompanyStore } from '../../stores/company'
import { message } from 'ant-design-vue'

vi.mock('../../composables/useIndianStates', () => ({
    useIndianStates: () => ({ loadStates: async () => [{ id: 's1', name: 'Karnataka', state_code: '29' }] })
}))

describe('Company Details Page', () => {
    const mockCompany = {
        id: '1',
        name: 'Tech Corp',
        status: 'active',
        contacts: [{
            contact_name: 'John Smith',
            email: 'john.smith@techcorp.com',
            phone: '+91 98765 43210',
            address: '123 Tech Street, Bangalore',
            gstin: '29ABCDE1234F1ZH'
        }],
        facility: 'Facility 1'
    }

    it('should render company details', async () => {
        const wrapper = await mountSuspended(CompanyDetailsPage, {
            route: {
                params: { id: '1' }
            },
            global: {
                plugins: [createTestingPinia({
                    createSpy: vi.fn,
                    initialState: {
                        company: {
                            currentCompany: mockCompany,
                            loading: false
                        }
                    }
                })]
            }
        })
        
        expect(wrapper.text()).toContain('Tech Corp')
        expect(wrapper.text()).toContain('123 Tech Street, Bangalore')
        // Check for edit link
        expect(wrapper.find('a[href="/companies/1/edit"]').exists()).toBe(true)
    })

    it('should fetch company and facilities on mount', async () => {
        const wrapper = await mountSuspended(CompanyDetailsPage, {
             route: {
                params: { id: '1' }
            },
            global: {
                plugins: [createTestingPinia({ createSpy: vi.fn })]
            }
        })
        const store = useCompanyStore()
        expect(store.fetchCompany).toHaveBeenCalledWith('1')
        expect(store.fetchCompanyFacilitiesAction).toHaveBeenCalledWith('1')
    })

    it('should render assigned facilities', async () => {
        const mockFacility = {
            id: 'map-1',
            company: '1',
            facility_id: 'fac-1',
            facility_name: 'HQ Campus',
            tower_name: 'Tower 1',
            floor_name: 'Floor 3'
        }
        const wrapper = await mountSuspended(CompanyDetailsPage, {
            route: {
                params: { id: '1' }
            },
            global: {
                plugins: [createTestingPinia({
                    createSpy: vi.fn,
                    initialState: {
                        company: {
                            currentCompany: mockCompany,
                            currentCompanyFacilities: [mockFacility],
                            loading: false
                        }
                    }
                })]
            }
        })
        expect(wrapper.text()).toContain('HQ Campus')
        expect(wrapper.text()).toContain('Tower 1')
        expect(wrapper.text()).toContain('Floor 3')
    })

    it('should configure Employee List table with pagination', async () => {
        const wrapper = await mountSuspended(CompanyDetailsPage, {
            route: {
                params: { id: '1' }
            },
            global: {
                plugins: [createTestingPinia({
                    createSpy: vi.fn,
                    initialState: {
                        company: {
                            currentCompany: mockCompany,
                            loading: false
                        }
                    }
                })]
            }
        })

        expect(wrapper.text()).toContain('Employee List')
        const tables = wrapper.findAllComponents({ name: 'ATable' })
        expect(tables.length).toBeGreaterThan(0)
    })

    it('should show the backend error message when QR code generation fails', async () => {
        const errorSpy = vi.spyOn(message, 'error').mockImplementation(() => ({}) as any)
        const wrapper = await mountSuspended(CompanyDetailsPage, {
            route: {
                params: { id: '1' }
            },
            global: {
                plugins: [createTestingPinia({ createSpy: vi.fn })]
            }
        })
        const store = useCompanyStore()
        vi.mocked(store.generateCompanyQRCode).mockRejectedValueOnce(
            Object.assign(new Error('HTTP 400'), { data: { message: 'Facility is not mapped to this company' } })
        )

        await (wrapper.vm as any).generateQR('fac-1', 'Tech Corp')

        expect(store.generateCompanyQRCode).toHaveBeenCalledWith('1', 'Tech Corp', 'fac-1')
        expect(errorSpy).toHaveBeenCalledWith('Facility is not mapped to this company')
        errorSpy.mockRestore()
    })

    it('should call the store QR action and show success when QR code generation succeeds', async () => {
        const successSpy = vi.spyOn(message, 'success').mockImplementation(() => ({}) as any)
        const wrapper = await mountSuspended(CompanyDetailsPage, {
            route: {
                params: { id: '1' }
            },
            global: {
                plugins: [createTestingPinia({ createSpy: vi.fn })]
            }
        })
        const store = useCompanyStore()

        await (wrapper.vm as any).generateQR('fac-1', 'Tech Corp')

        expect(store.generateCompanyQRCode).toHaveBeenCalledWith('1', 'Tech Corp', 'fac-1')
        expect(successSpy).toHaveBeenCalledWith('QR Code generated successfully')
        successSpy.mockRestore()
    })

    it('shows the billing state name', async () => {
        const company = { ...mockCompany, contacts: [{ ...mockCompany.contacts[0], billing_state: 's1' }] }
        const wrapper = await mountSuspended(CompanyDetailsPage, {
            route: { params: { id: '1' } },
            global: { plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { company: { currentCompany: company, loading: false } } })] }
        })
        await vi.waitFor(() => expect(wrapper.text()).toContain('Karnataka'))
    })

    it.each([[['invoices-termsheets:view'], true], [['invoices-list:view'], false]])('termsheets card with %s: %s', async (permissions, shown) => {
        const wrapper = await mountSuspended(CompanyDetailsPage, {
            route: { params: { id: '1' } },
            global: {
                plugins: [createTestingPinia({ createSpy: vi.fn, initialState: { company: { currentCompany: mockCompany, loading: false }, auth: { modules: ['invoices'], permissions } } })],
                stubs: { CompanyTermsheetsCard: { template: '<div data-testid="termsheets-card" />' } }
            }
        })
        expect(wrapper.find('[data-testid="termsheets-card"]').exists()).toBe(shown)
    })
})

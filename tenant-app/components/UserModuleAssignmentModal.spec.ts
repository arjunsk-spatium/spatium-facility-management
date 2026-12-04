import { mount } from '@vue/test-utils'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { message } from 'ant-design-vue'
import UserModuleAssignmentModal from './UserModuleAssignmentModal.vue'

const mockSystemModules = [
    {
        id: 'mod-1',
        module: 'Visitors',
        submodules: [
            {
                id: 'sub-1',
                name: 'All Visitors',
                permissions: [
                    { id: 'perm-1', name: 'View', key: 'view' },
                    { id: 'perm-2', name: 'Create', key: 'create' }
                ],
                features: [
                    {
                        id: 'feat-1',
                        name: 'Export Data',
                        permissions: [
                            { id: 'feat-perm-1', name: 'Export', key: 'export' }
                        ]
                    }
                ]
            }
        ]
    }
]

const mockUser = {
    id: 'user-1',
    name: 'John Doe',
    email: 'john@example.com',
    role: 'Admin',
    modules: []
}

const assignModulesToUser = vi.fn().mockResolvedValue(true)
const getUserAssignedModules = vi.fn().mockResolvedValue({ submodules: ['perm-1'], features: [] })
const getAllSystemModules = vi.fn().mockResolvedValue(mockSystemModules)

vi.mock('../composables/userService', () => ({
    useUserService: () => ({
        getAllSystemModules,
        getUserAssignedModules,
        assignModulesToUser
    })
}))

let permissions: string[] = []
let signedInId = 'me'
const fetchModules = vi.fn().mockResolvedValue(undefined)
vi.mock('../stores/auth', () => ({
    useAuthStore: () => ({ user: { id: signedInId }, fetchModules, hasPermission: (p: string) => permissions.includes(p) })
}))

vi.mock('ant-design-vue', async () => {
    const actual = await vi.importActual('ant-design-vue')
    return {
        ...actual as any,
        message: {
            success: vi.fn(),
            error: vi.fn(),
            warning: vi.fn()
        }
    }
})

const modalStub = {
    template: '<div class="a-modal"><div class="modal-title">{{ title }}</div><slot name="footer" /><slot /></div>',
    props: ['open', 'title'],
    emits: ['update:open', 'cancel']
}

const checkboxStub = {
    template: '<span class="a-checkbox"><slot /></span>',
    props: ['checked', 'indeterminate', 'disabled'],
    emits: ['change']
}

const stubs = {
    'a-modal': modalStub,
    'a-checkbox': checkboxStub,
    'a-button': { template: '<button><slot /></button>' }
}

describe('UserModuleAssignmentModal', () => {
    beforeEach(() => {
        vi.clearAllMocks()
        permissions = ['users-management:manage_access']
        signedInId = 'me'
        assignModulesToUser.mockResolvedValue(true)
        getUserAssignedModules.mockResolvedValue({ submodules: ['perm-1'], features: [] })
    })

    it('mounts and loads module state when opened', async () => {
        const wrapper = mount(UserModuleAssignmentModal, {
            props: {
                user: mockUser,
                open: true
            },
            global: { stubs }
        })

        await new Promise(resolve => setTimeout(resolve, 0))

        expect(wrapper.text()).toContain('Manage Access - John Doe')
        expect(wrapper.text()).toContain('Visitors')
        expect(wrapper.text()).toContain('All Visitors')
    })

    it('toggles a permission badge and saves', async () => {
        const wrapper = mount(UserModuleAssignmentModal, {
            props: {
                user: mockUser,
                open: true
            },
            global: { stubs }
        })

        await new Promise(resolve => setTimeout(resolve, 0))

        const badges = wrapper.findAll('span')
        const createBadge = badges.find(b => b.text() === 'Create')
        expect(createBadge).toBeDefined()
        await createBadge!.trigger('click')

        const saveButton = wrapper.findAll('button').find(b => b.text().includes('Save Changes'))
        expect(saveButton).toBeDefined()
        await saveButton!.trigger('click')

        await new Promise(resolve => setTimeout(resolve, 0))

        expect(assignModulesToUser).toHaveBeenCalledWith('user-1', expect.arrayContaining(['perm-1', 'perm-2']), [])
        expect(wrapper.emitted('saved')).toBeTruthy()
    })

    it('automatically selects View permission when non-view permission (e.g. Create) is selected', async () => {
        getUserAssignedModules.mockResolvedValueOnce({ submodules: [], features: [] })

        const wrapper = mount(UserModuleAssignmentModal, {
            props: {
                user: mockUser,
                open: true
            },
            global: { stubs }
        })

        await new Promise(resolve => setTimeout(resolve, 0))

        const badges = wrapper.findAll('span')
        const createBadge = badges.find(b => b.text() === 'Create')
        expect(createBadge).toBeDefined()
        await createBadge!.trigger('click')

        const saveButton = wrapper.findAll('button').find(b => b.text().includes('Save Changes'))
        expect(saveButton).toBeDefined()
        await saveButton!.trigger('click')

        await new Promise(resolve => setTimeout(resolve, 0))

        expect(assignModulesToUser).toHaveBeenCalledWith('user-1', expect.arrayContaining(['perm-1', 'perm-2']), [])
    })

    it('automatically selects View permission when a feature permission is selected', async () => {
        getUserAssignedModules.mockResolvedValueOnce({ submodules: [], features: [] })

        const wrapper = mount(UserModuleAssignmentModal, {
            props: {
                user: mockUser,
                open: true
            },
            global: { stubs }
        })

        await new Promise(resolve => setTimeout(resolve, 0))

        const badges = wrapper.findAll('span')
        const exportBadge = badges.find(b => b.text() === 'Export')
        expect(exportBadge).toBeDefined()
        await exportBadge!.trigger('click')

        const saveButton = wrapper.findAll('button').find(b => b.text().includes('Save Changes'))
        expect(saveButton).toBeDefined()
        await saveButton!.trigger('click')

        await new Promise(resolve => setTimeout(resolve, 0))

        expect(assignModulesToUser).toHaveBeenCalledWith('user-1', expect.arrayContaining(['perm-1']), expect.arrayContaining(['feat-perm-1']))
    })

    it('disables View permission when non-view permission is selected, and re-enables it when unselected', async () => {
        getUserAssignedModules.mockResolvedValueOnce({ submodules: [], features: [] })

        const wrapper = mount(UserModuleAssignmentModal, {
            props: {
                user: mockUser,
                open: true
            },
            global: { stubs }
        })

        await new Promise(resolve => setTimeout(resolve, 0))

        const badges = wrapper.findAll('span')
        const viewBadge = badges.find(b => b.text() === 'View')!
        const createBadge = badges.find(b => b.text() === 'Create')!

        // Initially View is enabled (cursor-pointer) and unassigned
        expect(viewBadge.classes()).toContain('cursor-pointer')

        // Click Create -> View should auto-select and become disabled (cursor-not-allowed)
        await createBadge.trigger('click')
        expect(viewBadge.classes()).toContain('cursor-not-allowed')
        expect(viewBadge.classes()).toContain('opacity-60')

        // Clicking View while disabled should NOT toggle it off
        await viewBadge.trigger('click')
        expect(viewBadge.classes()).toContain('cursor-not-allowed')

        // Unselect Create -> View should become enabled (cursor-pointer) again
        await createBadge.trigger('click')
        expect(viewBadge.classes()).toContain('cursor-pointer')
        expect(viewBadge.classes()).not.toContain('cursor-not-allowed')
    })

    const open = async () => {
        const wrapper = mount(UserModuleAssignmentModal, { props: { user: mockUser, open: true }, global: { stubs } })
        await new Promise(resolve => setTimeout(resolve, 0))
        return wrapper
    }
    const chip = (w: any, name: string) => w.findAll('span').find((b: any) => b.text() === name)!
    const save = (w: any) => w.findAll('button').find((b: any) => b.text().includes('Save Changes'))

    it.each([
        ['the backend message', { statusCode: 403, data: { message: 'You need the Manage Access permission to change permissions.' } },
            'You need the Manage Access permission to change permissions.'],
        ['the reason behind a generic message', { statusCode: 403, data: { message: 'You do not have permission to perform this action.',
            error: { type: 'FORBIDDEN', details: 'You need the Manage Access permission to change permissions.' } } },
            'You need the Manage Access permission to change permissions.'],
        ['the message when details are fields', { data: { message: 'Invalid request.', error: { details: { user: ['x'] } } } }, 'Invalid request.'],
        ['that the last admin must stay', { statusCode: 400, data: { code: 'VALIDATION_ERROR', message: 'At least one active user must keep the Manage Access permission.',
            error: { type: 'VALIDATION', fields: { non_field_errors: [{ code: 'INVALID', message: 'At least one active user must keep the Manage Access permission.' }] } } } },
            'At least one active user must keep the Manage Access permission.'],
        ['the fallback without a message', new Error('network'), 'Failed to update modules']
    ])('shows %s and keeps the window and choices', async (_name, error, text) => {
        assignModulesToUser.mockRejectedValueOnce(error)
        const wrapper = await open()
        await chip(wrapper, 'Create').trigger('click')
        await save(wrapper).trigger('click')
        await new Promise(resolve => setTimeout(resolve, 0))

        expect(message.error).toHaveBeenCalledWith(text)
        expect(wrapper.emitted('update:open')).toBeFalsy()
        expect(wrapper.emitted('saved')).toBeFalsy()
        expect(chip(wrapper, 'Create').classes()).toContain('bg-green-100')
        expect(save(wrapper)).toBeDefined()
    })

    it.each(['users-management:manage_access', 'user_management:manage_access'])('shows Save with %s', async (permission) => {
        permissions = [permission]
        const wrapper = await open()
        await chip(wrapper, 'Create').trigger('click')
        expect(save(wrapper)).toBeDefined()
    })

    it.each([[[]], [['users-management:update', 'users-management:create', 'user_management:update', 'user_management:create', 'users-operational:manage_access']]])('is read-only with %j', async (granted: string[]) => {
        permissions = granted
        getUserAssignedModules.mockResolvedValueOnce({ submodules: [], features: [] })
        const wrapper = await open()
        for (const name of ['View', 'Create', 'Export']) {
            await chip(wrapper, name).trigger('click')
            expect(chip(wrapper, name).classes()).toContain('cursor-not-allowed')
            expect(chip(wrapper, name).classes()).toContain('bg-gray-100')
        }
        const boxes = wrapper.findAllComponents('.a-checkbox') as any[]
        expect(boxes).toHaveLength(2)
        for (const box of boxes) {
            expect(box.props('disabled')).toBe(true)
            box.vm.$emit('change')
        }
        await wrapper.vm.$nextTick()
        expect(chip(wrapper, 'Create').classes()).toContain('bg-gray-100')
        expect(save(wrapper)).toBeUndefined()
    })

    it.each([['own access', 'user-1', 1], ["someone else's access", 'me', 0]])('saving %s refreshes permissions only when it is yours', async (_n, id, calls) => {
        signedInId = id as string
        const wrapper = await open()
        await chip(wrapper, 'Create').trigger('click')
        await save(wrapper).trigger('click')
        await new Promise(resolve => setTimeout(resolve, 0))

        expect(wrapper.emitted('saved')).toBeTruthy()
        expect(fetchModules).toHaveBeenCalledTimes(calls as number)
    })

    it('a refused save of your own access does not refresh permissions', async () => {
        signedInId = 'user-1'
        assignModulesToUser.mockRejectedValueOnce(new Error('no'))
        const wrapper = await open()
        await chip(wrapper, 'Create').trigger('click')
        await save(wrapper).trigger('click')
        await new Promise(resolve => setTimeout(resolve, 0))
        expect(fetchModules).not.toHaveBeenCalled()
    })
})
